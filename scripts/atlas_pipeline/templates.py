"""Fetch template anatomy and turn surface/volume data into RAS meshes."""

import os
import shutil
from urllib.error import URLError
from urllib.request import urlopen
from pathlib import Path
from uuid import uuid4
import xml.etree.ElementTree as ET

import nibabel as nib
from nibabel.affines import apply_affine
from nilearn import datasets, surface
import numpy as np
import requests
from scipy.ndimage import gaussian_filter, label
import trimesh

from atlas_spec import BRAIN_MAX, BRAIN_MIN, CACHE, PROXY
from geometry import field_mesh, tube

MNI305_TO_MNI152 = np.array([
    [0.9975, -0.0073, 0.0176, -0.0429],
    [0.0146, 1.0009, -0.0024, 1.5496],
    [-0.0130, -0.0093, 0.9971, 1.1840],
    [0, 0, 0, 1],
])

FSL_ARCHIVE = ("https://ftp.nmr.mgh.harvard.edu/pub/dist/freesurfer/tutorial_packages_centos6/"
               "centos6/freesurfer-fsl-matlab-Linux-centos6_x86_64-dev/freesurfer/fsl_507/data/atlases")
CEREBELLUM_NIFTI = "Cerebellum/Cerebellum-MNIfnirt-maxprob-thr25-1mm.nii.gz"
CEREBELLUM_XML = "Cerebellum_MNIfnirt.xml"


def fetch_with_retry(action, name):
    try:
        return action()
    except (OSError, URLError, requests.RequestException) as first:
        print(f"{name}: initial fetch failed ({first}). Retrying via {PROXY}.", flush=True)
        keys = ("HTTP_PROXY", "HTTPS_PROXY")
        saved = {key: os.environ.get(key) for key in keys}
        try:
            for key in keys:
                os.environ[key] = PROXY
            return action()
        finally:
            for key, value in saved.items():
                if value is None:
                    os.environ.pop(key, None)
                else:
                    os.environ[key] = value


def cortex():
    fsaverage = fetch_with_retry(
        lambda: datasets.fetch_surf_fsaverage("fsaverage5", data_dir=str(CACHE / "nilearn")), "fsaverage5",
    )
    registered = {}
    for side in ("left", "right"):
        vertices, faces = surface.load_surf_mesh(fsaverage[f"pial_{side}"])
        sign = -1 if side == "left" else 1
        if vertices.shape != (10242, 3) or faces.shape != (20480, 3):
            raise ValueError(f"Unexpected fsaverage5 topology on the {side}")
        if not np.isfinite(vertices).all() or np.median(sign * vertices[:, 0]) < 10:
            raise ValueError(f"Unexpected fsaverage5 pial orientation on the {side}")
        ras = apply_affine(MNI305_TO_MNI152, vertices)
        registered[side] = (ras, faces)
        print(f"fsaverage5 {side}: input RAS bounds {vertices.min(0).round(2).tolist()} "
              f"to {vertices.max(0).round(2).tolist()}", flush=True)
    all_vertices = np.vstack([v for v, _ in registered.values()])

    # One shared Y/Z scale about AC preserves the interhemispheric relationships.
    scale = np.minimum(1, np.minimum(
        (np.asarray(BRAIN_MIN)[1:] + .1) / all_vertices.min(axis=0)[1:],
        (np.asarray(BRAIN_MAX)[1:] - .1) / all_vertices.max(axis=0)[1:],
    ))
    print(f"fsaverage5: MNI305-to-MNI152 affine; Y/Z fit scales {scale.tolist()}", flush=True)
    meshes = {}
    for side, (vertices, faces) in registered.items():
        sign = -1 if side == "left" else 1
        lateral = sign * vertices[:, 0]
        # A smooth medial shift decays laterally and keeps this fit monotonic.
        shift = max(0, 0.15 - lateral.min())
        lateral += shift * np.exp(-((lateral - lateral.min()) / 16) ** 2)
        lateral *= min(1, (BRAIN_MAX[0] - .1) / lateral.max())
        vertices[:, 0] = sign * lateral
        vertices[:, 1:] *= scale
        meshes[side] = trimesh.Trimesh(vertices=vertices, faces=faces, process=False)
    return meshes


def _load_fsl_file(relative, loader):
    in_fsl = os.environ.get("FSLDIR")
    if in_fsl:
        installed = Path(in_fsl) / "data" / "atlases" / relative
        if installed.is_file():
            return loader(installed)
    path = CACHE / "fsl" / relative
    if path.is_file():
        return loader(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    pending = path.with_name(f"download-{uuid4().hex}-{path.name}")

    def download():
        with urlopen(f"{FSL_ARCHIVE}/{relative}", timeout=25) as response, pending.open("wb") as target:
            shutil.copyfileobj(response, target)

    try:
        fetch_with_retry(download, relative)
        loader(pending)
        pending.replace(path)
    finally:
        pending.unlink(missing_ok=True)
    return loader(path)


def _label_mesh(mask, affine):
    components, count = label(mask)
    if count == 0:
        raise ValueError("An expected atlas label has no voxels")
    sizes = np.bincount(components.ravel())
    sizes[0] = 0
    valid = sizes >= min(12, int(sizes.max()))
    retained = valid[components]
    extent = np.nonzero(retained)
    slices = tuple(slice(int(axis.min()), int(axis.max()) + 1) for axis in extent)
    offset = [bound.start - 3 for bound in slices]
    padded = np.pad(retained[slices], 3).astype(np.float32)
    smooth = gaussian_filter(padded, .65)
    mesh = field_mesh(smooth, offset, (1, 1, 1), level=.38)
    mesh.apply_transform(affine)
    return mesh


def subcortical():
    atlas = fetch_with_retry(
        lambda: datasets.fetch_atlas_harvard_oxford(
            "sub-maxprob-thr25-1mm", data_dir=os.environ.get("FSLDIR") or str(CACHE / "nilearn"),
        ), "Harvard–Oxford subcortical atlas",
    )
    image = nib.as_closest_canonical(atlas.maps)
    data = np.asarray(image.dataobj)
    labels = {name.strip().casefold().replace("ventrical", "ventricle"): i
              for i, name in enumerate(atlas.labels)}

    def segment(name):
        return _label_mesh(data == labels[name.casefold()], image.affine)

    result = {}
    ventricles = {}
    for side in ("left", "right"):
        name = side.title()
        sign = -1 if side == "left" else 1
        result[f"basal_ganglia_{side}"] = {
            part: segment(f"{name} {part}") for part in ("Caudate", "Putamen", "Pallidum")
        }
        result[f"thalamus_{side}"] = {"Thalamus": segment(f"{name} Thalamus")}
        result[f"hippocampus_{side}"] = {
            part: segment(f"{name} {part}") for part in ("Hippocampus", "Amygdala")
        }
        ventricles[f"{name} lateral ventricle"] = segment(f"{name} Lateral Ventricle")
        # The template captures the frontal horns. These splines make the
        # temporal/occipital extensions and interventricular opening explicit.
        for horn, points, radii in (
            ("temporal horn", [(19, -35, 10), (25, -40, 0), (30, -35, -11), (29, -19, -17),
                               (29, -13, -18)], (1.8, 2.1, 2.3, 1.35, .65)),
            ("occipital horn", [(17, -35, 12), (20, -46, 10), (21, -55, 8), (19, -63, 8)],
             (2.0, 2.2, 1.5, .65)),
            ("interventricular foramen", [(7, 3, 15), (4, 1, 11), (1, 0, 7)], (1.5, 1.4, 1.25)),
        ):
            ventricles[f"{name} {horn}"] = tube([(sign * x, y, z) for x, y, z in points], radii)
    ventricles.update({
        "Third ventricle": tube([(0, 1, 2), (0, -5, 8), (0, -14, 8), (0, -21, 1)],
                                (1.2, 3.0, 3.1, 1.15), aspect=1.7),
        "Cerebral aqueduct": tube([(0, -21, 1), (0, -29, -5), (0, -34, -15), (0, -38, -20)],
                                  (1.15, .85, .85, 1.15)),
        "Fourth ventricle": tube([(0, -38, -20), (0, -43, -26), (0, -45, -31), (0, -45, -44)],
                                 (1.15, 4.1, 5.4, .75), aspect=1.7),
    })
    result["ventricles"] = ventricles
    stem_label = next(value for name, value in labels.items() if "brain" in name and "stem" in name)
    i, j, k = np.ogrid[:data.shape[0], :data.shape[1], :data.shape[2]]
    affine = image.affine
    # Angled division planes in world coordinates through the pontine junctions.
    plane = (affine[2, 0] + .17 * affine[1, 0]) * i + (affine[2, 1] + .17 * affine[1, 1]) * j
    plane = plane + (affine[2, 2] + .17 * affine[1, 2]) * k + affine[2, 3] + .17 * affine[1, 3]
    stem = data == stem_label
    result["brainstem"] = {
        "Midbrain": _label_mesh(stem & (plane >= -22), affine),
        "Pons": _label_mesh(stem & (plane >= -45) & (plane < -22), affine),
        "Medulla": _label_mesh(stem & (plane < -45), affine),
    }
    return result


def cerebellum():
    image = nib.as_closest_canonical(_load_fsl_file(CEREBELLUM_NIFTI, nib.load))
    xml = _load_fsl_file(CEREBELLUM_XML, ET.parse)
    by_region = {"Left": [], "Right": [], "Vermis": []}
    for entry in xml.findall(".//label"):
        region = entry.text.strip().split()[0].title()
        if region in by_region:
            by_region[region].append(int(entry.attrib["index"]) + 1)
    data = np.asarray(image.dataobj)
    return {f"{region} cerebellum": _label_mesh(np.isin(data, indices), image.affine)
            for region, indices in by_region.items()}
