"""Build the NeuroApproach learning atlas. Run from the project's .venv."""

import hashlib
import json
from pathlib import Path
from shutil import copyfile
import sys
from uuid import uuid4

import numpy as np
import trimesh
from nibabel.filebasedimages import ImageFileError

from atlas_spec import (
    ATLAS, BODY_PARTS_FACES, BODY_PARTS_LICENSE, BODY_PARTS_SOURCE, BODY_PARTS_TO_RAS,
    CACHE, COORDINATES, FSL_LICENSE, FSAVERAGE_LICENSE, FSAVERAGE_SOURCE,
    RAS_TO_THREE, REFERENCES, STYLES, VERTEX_AO,
)
from bodyparts3d import BASE, CERVICAL, VAULT, build_body_parts, extend_medulla
from geometry import bake_vertex_ao, load_ras_meshes
from landmarks import dura, midline
from routes import neurovascular
from templates import cerebellum, cortex, subcortical
from validate_atlas import validate

AUTHORED = "neuroapproach_schematic_ras"
AUTHORED_TERMS = "Original project geometry"


def _prepared(mesh, target_faces):
    trimesh.repair.fix_normals(mesh, multibody=True)
    if not mesh.is_volume:
        raise ValueError("source mesh is not a closed outward-facing volume")
    if len(mesh.faces) <= target_faces:
        return mesh
    reduced = mesh.simplify_quadric_decimation(face_count=target_faces)
    trimesh.repair.fix_normals(reduced, multibody=True)
    if (not reduced.is_volume or np.any(reduced.bounds[0] < mesh.bounds[0] - .00001)
            or np.any(reduced.bounds[1] > mesh.bounds[1] + .00001)):
        print(f"  Kept {len(mesh.faces)} source faces to preserve topology and bounds.", flush=True)
        return mesh
    return reduced


def _export(path, key, meshes, source, license_name):
    layer, color, opacity = STYLES[key]
    rgba = [int(color[start:start + 2], 16) for start in (1, 3, 5)] + [round(255 * opacity)]
    material = trimesh.visual.material.PBRMaterial(
        name=key, baseColorFactor=rgba, metallicFactor=0, roughnessFactor=.85,
        alphaMode="BLEND" if opacity < 1 else "OPAQUE", doubleSided=False,
    )
    ao = VERTEX_AO.get(key)

    def vertex_color_material(tree):
        srgb = np.asarray(rgba[:3]) / 255
        linear = np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)
        tree["materials"] = [{
            "name": key,
            "pbrMetallicRoughness": {"baseColorFactor": [*linear.tolist(), opacity],
                                     "metallicFactor": 0, "roughnessFactor": 0.85},
            "alphaMode": "BLEND" if opacity < 1 else "OPAQUE",
        }]
        for item in tree["meshes"]:
            for primitive in item["primitives"]:
                primitive["material"] = 0

    scene = trimesh.Scene()
    budget = 16_000 if layer == "cortex" else 3_500
    ras = {}
    for name, mesh in meshes.items():
        try:
            smooth_normals = mesh.metadata.get("smooth_vertex_normals")
            prepared = mesh if key in BODY_PARTS_FACES else _prepared(mesh, budget)
            if smooth_normals is not None and len(smooth_normals) == len(prepared.vertices):
                prepared.metadata["smooth_vertex_normals"] = smooth_normals
            ras[name] = prepared
        except ValueError as error:
            raise ValueError(f"{key}/{name}: {error}") from error
    all_ras = trimesh.util.concatenate(list(ras.values()))
    entry = {
        "id": key,
        "file": path.name,
        "layer": layer,
        "source": source,
        "license": license_name,
        "boundsRas": {"min": all_ras.bounds[0].tolist(), "max": all_ras.bounds[1].tolist()},
        "centroidRas": all_ras.centroid.tolist(),
        "vertices": len(all_ras.vertices),
        "faces": len(all_ras.faces),
        "defaultColor": color,
        "defaultOpacity": opacity,
    }
    rot_norm = np.asarray(RAS_TO_THREE, dtype=float)[:3, :3] * 100.0
    for name, mesh in ras.items():
        smooth_normals = mesh.metadata.pop("smooth_vertex_normals", None)
        mesh.apply_transform(RAS_TO_THREE)
        trimesh.repair.fix_normals(mesh, multibody=True)
        if not mesh.is_volume:
            raise ValueError(f"{key}/{name}: exported mesh failed outward-normal check")
        if smooth_normals is not None and len(smooth_normals) == len(mesh.vertices):
            transformed = smooth_normals @ rot_norm.T
            transformed /= np.maximum(np.linalg.norm(transformed, axis=1, keepdims=True), 1e-12)
            mesh.vertex_normals = transformed
        if ao:
            bake_vertex_ao(mesh, *ao)
        else:
            mesh.visual = trimesh.visual.TextureVisuals(material=material)
        scene.add_geometry(mesh, node_name=name, geom_name=name)
    raw_glb = scene.export(file_type="glb", include_normals=True,
                           tree_postprocessor=vertex_color_material if ao else None)
    path.write_bytes(raw_glb)
    entry["sha256"] = hashlib.sha256(raw_glb).hexdigest()[:12]
    print(f"{path.name:<34} {entry['vertices']:>7,} vertices {entry['faces']:>7,} faces", flush=True)
    return entry


def _volume_assets(output):
    preserved = {}
    try:
        volumes = subcortical()
    except (ImageFileError, PermissionError) as error:
        # A Step 1B rebuild can use previously published Harvard–Oxford
        # geometry when the existing Nilearn cache is unreadable.
        entries = json.loads((ATLAS / "manifest.json").read_text(encoding="utf-8"))["structures"]
        print(f"Using existing Harvard–Oxford GLBs because the volume cache is unreadable: {error}", flush=True)
        for entry in entries:
            if entry["source"].startswith("harvard_oxford_mni152") and entry["id"] != "brainstem":
                copyfile(ATLAS / entry["file"], output / entry["file"])
                preserved[entry["id"]] = entry
        volumes = {"brainstem": load_ras_meshes(ATLAS / "brainstem.glb")}
    volumes["brainstem"]["Medulla"] = extend_medulla(volumes["brainstem"]["Medulla"])
    return volumes, preserved


def _build(output: Path):
    print("Loading fsaverage5 pial surfaces and MNI152 volume atlases.", flush=True)
    cortical = cortex()
    assets = {
        f"cortex_{side}": ({f"{side.title()} pial cortex": mesh}, FSAVERAGE_SOURCE, FSAVERAGE_LICENSE)
        for side, mesh in cortical.items()
    }
    volumes, preserved = _volume_assets(output)
    for key, meshes in volumes.items():
        source = "harvard_oxford_mni152"
        if key in {"brainstem", "ventricles"}:
            source += "+neuroapproach_schematic_ras"
        assets[key] = (meshes, source, FSL_LICENSE)
    assets["cerebellum"] = (cerebellum(), "diedrichsen_fsl_mnifnirt", FSL_LICENSE)
    outer, cut_z = build_body_parts()
    assets.update({key: (meshes, BODY_PARTS_SOURCE, BODY_PARTS_LICENSE) for key, meshes in outer.items()})
    authored = {
        **midline(),
        **neurovascular(),
    }
    ref_meshes = {}
    for key in (
        "cortex_left",
        "cortex_right",
        "cerebellum",
        "brainstem",
        "hippocampus_left",
        "hippocampus_right",
        "ventricles",
    ):
        parts = assets[key][0] if key in assets else load_ras_meshes(ATLAS / f"{key}.glb")
        ref_meshes[key] = (trimesh.util.concatenate(list(parts.values())), parts)
    authored["dura_falx_tentorium"] = dura(reference_meshes=ref_meshes)
    assets.update({key: (meshes, AUTHORED, AUTHORED_TERMS) for key, meshes in authored.items()})
    manifest = {
        "coordinateSystem": COORDINATES,
        "rasToThree": [list(row) for row in RAS_TO_THREE],
        "bodyParts3dRegistration": {
            "matrix": [list(row) for row in BODY_PARTS_TO_RAS],
            "inputAxes": ["left", "posterior", "superior"],
            "neckCutZ": cut_z,
            "meshIds": {
                key: [f"FMA{identifier}" for identifier in identifiers]
                for key, identifiers in zip(BODY_PARTS_FACES, (VAULT, BASE, CERVICAL, (7163,)))
            },
            "method": "Axis sign conversion and three scale factors fitted against the fsaverage5 pial "
                      "surfaces and checked against the occipital opening and upper cervical canal.",
        },
        "centroidDefinition": "Area-weighted mesh surface centroid before export",
        "references": REFERENCES,
        "provenanceNotes": {
            "cortex": "FreeSurfer affine followed by an envelope fit. Nilearn lists the fsaverage5 dataset license as unknown. See the upstream terms for redistribution.",
            "ventricles": "Harvard–Oxford lateral ventricles with modeled temporal and occipital horn extensions, "
                           "interventricular foramina, third and fourth ventricles and aqueduct.",
            "brainstem": "Harvard–Oxford brainstem with authored pontine divisions and a modeled "
                         "medulla-to-cord transition through the BodyParts3D upper cervical canal.",
            "fslDerivatives": "Harvard–Oxford and Diedrichsen/FSL FNIRT atlas labels were converted to smoothed, decimated surfaces under CC BY-SA 4.0.",
            "bodyParts3d": "BodyParts3D 3.0, © DBCLS. The skull, facial bones, upper cervical spine, "
                           "and outer skin share one affine. The supplied skin exterior has smooth "
                           "ear regions. The skin is cut 12 mm below the C4 bone.",
            "schematicModels": "Dura, vessels, cranial nerves, callosum, fornix, pituitary and pineal use "
                               "authored landmarks for education. Clinical registration has not been validated.",
        },
        "structures": [
            preserved[key] if key in preserved else _export(output / f"{key}.glb", key, *assets[key])
            for key in STYLES
        ],
    }
    (output / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
                                         encoding="utf-8")


CALIBRATED_NEUROVASCULAR_KEYS = (
    "arteries_willis_anterior",
    "arteries_mca_left",
    "arteries_mca_right",
    "arteries_posterior",
    "veins_dural_sinuses",
    "veins_deep_galen",
    "cn1_olfactory",
    "cn2_optic",
    "cn3_4_6_ocular",
    "cn5_trigeminal",
    "cn7_8_cpa",
    "cn9_12_lower",
)


def _build_neurovascular_only(output: Path):
    manifest = json.loads((ATLAS / "manifest.json").read_text(encoding="utf-8"))
    for path in ATLAS.glob("*.glb"):
        copyfile(path, output / path.name)
    authored = neurovascular()
    updated = {
        key: _export(output / f"{key}.glb", key, authored[key], AUTHORED, AUTHORED_TERMS)
        for key in CALIBRATED_NEUROVASCULAR_KEYS
    }
    existing = {entry["id"]: entry for entry in manifest["structures"]}
    merged = []
    for key in STYLES:
        entry = updated.get(key) or existing[key]
        if "sha256" not in entry:
            entry = {**entry, "sha256": hashlib.sha256((output / entry["file"]).read_bytes()).hexdigest()[:12]}
        merged.append(entry)
    manifest["structures"] = merged
    (output / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
                                         encoding="utf-8")


def _build_dura_only(output: Path):
    manifest = json.loads((ATLAS / "manifest.json").read_text(encoding="utf-8"))
    for path in ATLAS.glob("*.glb"):
        copyfile(path, output / path.name)
    dura_entry = _export(output / "dura_falx_tentorium.glb", "dura_falx_tentorium", dura(), AUTHORED, AUTHORED_TERMS)
    existing = {entry["id"]: entry for entry in manifest["structures"]}
    merged = []
    for key in STYLES:
        entry = dura_entry if key == "dura_falx_tentorium" else existing[key]
        if "sha256" not in entry:
            entry = {**entry, "sha256": hashlib.sha256((output / entry["file"]).read_bytes()).hexdigest()[:12]}
        merged.append(entry)
    manifest["structures"] = merged
    (output / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
                                         encoding="utf-8")


def main():
    args = sys.argv[1:]
    neurovascular_only = "--neurovascular-only" in args
    dura_only = "--dura-only" in args
    CACHE.mkdir(parents=True, exist_ok=True)
    stage = CACHE / f"build-{uuid4().hex}"
    stage.mkdir()
    try:
        if dura_only:
            _build_dura_only(stage)
        elif neurovascular_only:
            _build_neurovascular_only(stage)
        else:
            _build(stage)
        if not validate(stage):
            return 1
        ATLAS.mkdir(parents=True, exist_ok=True)
        keys = ("dura_falx_tentorium",) if dura_only else (
            CALIBRATED_NEUROVASCULAR_KEYS if neurovascular_only else STYLES
        )
        for key in keys:
            copyfile(stage / f"{key}.glb", ATLAS / f"{key}.glb")
        copyfile(stage / "manifest.json", ATLAS / "manifest.json")
        print(f"Published {len(keys)} GLBs and manifest.json to {ATLAS}", flush=True)
        return 0
    except (OSError, KeyError, ValueError, RuntimeError) as error:
        print(f"Atlas build failed: {error}", file=sys.stderr)
        return 1
    finally:
        for file in stage.iterdir():
            file.unlink()
        stage.rmdir()


if __name__ == "__main__":
    raise SystemExit(main())
