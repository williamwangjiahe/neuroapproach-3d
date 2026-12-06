"""Project authored overlay seeds onto the current, exported RAS surfaces."""

import argparse
import json
import re

import numpy as np
from scipy.interpolate import PchipInterpolator
import trimesh

from atlas_spec import ATLAS, ROOT
from geometry import load_ras_meshes
from surface_queries import closest_point, radial_hits

SEEDS = ROOT / "scripts" / "atlas_pipeline" / "overlay_seeds.json"
APPROACHES = ROOT / "src" / "data" / "approaches.ts"
CATALOG = ROOT / "src" / "data" / "anatomyCatalog.ts"
BONE_FIELDS = {"boneFlapRas", "burrHolesRas", "defaultEntryRas"}
INCISION_FIELDS = {"pointsRas", "secondaryPointsRas"}
FIELD = re.compile(r"(?m)^([ \t]*)(\w+Ras): (\[\s*(?:\[[^\[\]]*\]\s*,?\s*)+\]|\[[^\[\]]*\])")
APPROACH = re.compile(r"(?m)^    id: '([^']+)',")
VARIANT = re.compile(r"(?m)^        id: '([^']+)',")
LANDMARK = re.compile(r"(\{ id: '([^']+)'[^\r\n]*?\bras: )(\[[^\]\r\n]+\])")


def _load_mesh(key):
    return trimesh.util.concatenate(list(load_ras_meshes(ATLAS / f"{key}.glb").values()))


def _exterior_skull():
    skull = trimesh.util.concatenate([_load_mesh(key) for key in ("skull_vault", "skull_base")])
    exterior_center = np.array([0., -12., 0.])
    rays = skull.triangles_center - exterior_center
    radii = np.linalg.norm(rays, axis=1)
    directions = rays / radii[:, None]
    _, last = radial_hits(skull, exterior_center, directions)
    # Only select the external table, including the exterior faces of the
    # cranial base and facial bones. Internal surfaces are behind another hit.
    faces = np.flatnonzero((np.abs(last - radii) < .05)
                           & (np.einsum("ij,ij->i", skull.face_normals, directions) > 0))
    return skull.submesh([faces], append=True, repair=False)


def _skin():
    mesh = load_ras_meshes(ATLAS / "skin_head_neck.glb")["Outer head and neck"]
    cut_z = mesh.bounds[0, 2]
    vertices_z = mesh.triangles[:, :, 2]
    exterior = (vertices_z.max(axis=1) > cut_z + .05) & mesh.nondegenerate_faces()
    return mesh.submesh([np.flatnonzero(exterior)], append=True, repair=False)


def _auricles():
    return load_ras_meshes(ATLAS / "skin_head_neck.glb")["Bilateral auricles"]


def _verify_ear_clearance(auricles, approach_id, variant_id, points):
    points = np.asarray(points)
    x, y, z = points.T
    footprint = (np.abs(x) > 65) & (y >= -35.5) & (y <= 4.5) & (z >= -95.5) & (z <= -28.)
    if footprint.any():
        raise ValueError(f"{approach_id}/{variant_id}: incision enters the auricular attachment footprint")
    # The viewport also renders the RAS overlays reflected across the midline.
    _, distances, _ = closest_point(auricles, np.vstack((points, points * [-1, 1, 1])))
    clearance = distances.min()
    if clearance < 4.:
        raise ValueError(f"{approach_id}/{variant_id}: {clearance:.3f} mm auricle clearance, requires 4.0 mm")
    return clearance


def _piriform_aperture():
    mesh = _load_mesh("skull_base")
    x, y, z = mesh.triangles_center.T
    rim = (np.abs(x) <= 15.) & (y >= 88.) & (y <= 106.) & (z >= -96.) & (z <= -77.)
    return mesh.submesh([np.flatnonzero(rim)], append=True, repair=False)


def _sample_incision(seeds):
    length = np.linalg.norm(np.diff(seeds, axis=0), axis=1)
    distance = np.r_[0, np.cumsum(length)]
    # Include every authored point. Intermediate samples keep the rendered
    # spline close to the surface between widely spaced incision controls.
    intervals = [
        np.linspace(start, end, max(1, int(np.ceil(step / 4.))) + 1)[:-1]
        for start, end, step in zip(distance[:-1], distance[1:], length)
    ]
    samples = PchipInterpolator(distance, seeds)(np.concatenate(intervals + [distance[-1:]]))
    samples[np.r_[0, np.cumsum([len(interval) for interval in intervals])]] = seeds
    return samples


def _project(mesh, points, offset):
    if np.asarray(points).size == 0:
        return []
    seeds = np.asarray(points, dtype=float)
    directly_on, _, triangles = closest_point(mesh, np.atleast_2d(seeds))
    normals = mesh.face_normals[triangles]
    results = directly_on + normals * offset
    # At a concave junction, offsetting from one triangle can move a point
    # toward another. Correct against the nearest surface until the gap holds.
    pending = np.arange(len(results))
    for _ in range(24):
        nearest, distance, faces = closest_point(mesh, results[pending])
        outward = mesh.face_normals[faces]
        displacement = results[pending] - nearest
        outside = np.einsum("ij,ij->i", displacement, outward) >= 0
        signed_gap = np.where(outside, distance, -distance)
        short = signed_gap < offset - .001
        if not short.any():
            break
        pending = pending[short]
        direction = outward[short].copy()
        along_gap = (outside & (distance > 1e-8))[short]
        direction[along_gap] = displacement[short][along_gap] / distance[short][along_gap, None]
        results[pending] += direction * (offset - signed_gap[short])[:, None]
    else:
        raise ValueError(f"Unable to maintain {offset} mm of outward surface clearance")
    results = results.round(6)
    return (results[0] if seeds.ndim == 1 else results).tolist()


def _project_incision(skin, seeds):
    projected = np.asarray(_project(skin, _sample_incision(seeds), 1.5))
    # A deep seed near a concavity can jump between two exterior regions.
    # Fill those gaps with additional samples projected along the surface.
    for _ in range(5):
        steps = np.linalg.norm(np.diff(projected, axis=0), axis=1)
        gaps = np.flatnonzero(steps > 7.)
        if not len(gaps):
            return projected.tolist()
        midpoint = (projected[gaps] + projected[gaps + 1]) / 2
        inserts = _project(skin, midpoint, 1.5)
        projected = np.insert(projected, gaps + 1, inserts, axis=0)
    if np.any(np.linalg.norm(np.diff(projected, axis=0), axis=1) > 7.):
        raise ValueError("Incision could not be sampled continuously on the skin")
    return projected.tolist()


def _format_incision(points, newline, indent):
    rows = [
        indent + "  " + ", ".join(json.dumps(point) for point in points[start:start + 3])
        for start in range(0, len(points), 3)
    ]
    return "[" + newline + ("," + newline).join(rows) + "," + newline + indent + "]"


def _replace_fields(source, fields, allowed, render):
    seen = set()

    def replace(match):
        indent, field, _ = match.groups()
        if field not in allowed:
            return match[0]
        if field in seen or field not in fields:
            raise ValueError(f"Unexpected overlay field {field}")
        seen.add(field)
        return f"{indent}{field}: {render(fields[field], indent)}"

    updated = FIELD.sub(replace, source)
    if seen != fields.keys():
        raise ValueError(f"Missing overlay fields: {sorted(fields.keys() - seen)}")
    return updated


def _replace_approaches(source, seeds, skin, skull, auricles):
    entries = APPROACH.split(source)
    newline = "\r\n" if "\r\n" in source else "\n"
    seen = set()
    minimum_clearance = np.inf
    for i in range(1, len(entries), 2):
        identifier = entries[i]
        fields = seeds[identifier]
        if identifier in seen or fields.keys() != BONE_FIELDS | {"incisionVariants"}:
            raise ValueError(f"Unexpected approach overlay fields for {identifier}")
        bone = {key: _project(skull, fields[key], .5) for key in BONE_FIELDS
                if key != "defaultEntryRas"}
        entry_mesh = _piriform_aperture() if identifier == "endoscopic-endonasal" else skull
        bone["defaultEntryRas"] = _project(entry_mesh, fields["defaultEntryRas"], .5)
        body = _replace_fields(entries[i + 1], bone, BONE_FIELDS, lambda points, _: json.dumps(points))
        variants = VARIANT.split(body)
        variant_ids = variants[1::2]
        variant_seeds = fields["incisionVariants"]
        if len(variant_ids) != len(variant_seeds) or set(variant_ids) != variant_seeds.keys():
            raise ValueError(f"Incision variants differ from saved seeds for {identifier}")
        projected = [variants[0]]
        for variant, content in zip(variant_ids, variants[2::2]):
            try:
                incisions = {key: _project_incision(skin, points)
                             for key, points in variant_seeds[variant].items()}
                if variant == "trauma-kempe":
                    junction = incisions["secondaryPointsRas"][-1]
                    if junction not in incisions["pointsRas"][1:-1]:
                        raise ValueError("The Kempe T-bar must end at an interior vertex of the primary incision")
                content = _replace_fields(content, incisions, INCISION_FIELDS,
                                          lambda points, indent: _format_incision(points, newline, indent))
            except ValueError as error:
                raise ValueError(f"{identifier}/{variant}: {error}") from error
            clearance = _verify_ear_clearance(auricles, identifier, variant,
                                              [point for points in incisions.values() for point in points])
            minimum_clearance = min(minimum_clearance, clearance)
            projected.extend((f"        id: '{variant}',", content))
        entries[i + 1] = "".join(projected)
        seen.add(identifier)
    if seen != seeds.keys():
        raise ValueError("The surgical approach list differs from the saved overlay seeds")
    updated = entries[0] + "".join(f"    id: '{entries[i]}'," + entries[i + 1] for i in range(1, len(entries), 2))
    return updated, minimum_clearance


def _replace_landmarks(source, seeds, skull):
    matches = list(LANDMARK.finditer(source))
    if {match[2] for match in matches} != seeds.keys():
        raise ValueError("The craniometric landmark list differs from the saved overlay seeds")
    projected = _project(skull, [seeds[match[2]] for match in matches], .5)
    coordinates = dict(zip((match[2] for match in matches), projected))
    # The original nasion seed lies behind the actual nasal bridge. Restrict
    # the nearest-face query to the measured FMA52734/53647/53648 frontonasal junction.
    center = skull.triangles_center
    near_suture = (np.abs(center[:, 0]) < 2.5) & (center[:, 1] > 96.) & (np.abs(center[:, 2] + 32.) < 1.5)
    junction = skull.submesh([np.flatnonzero(near_suture)], append=True, repair=False)
    coordinates["nasion"] = _project(junction, seeds["nasion"], .5)
    return LANDMARK.sub(lambda match: match[1] + json.dumps(coordinates[match[2]]), source)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify saved coordinates without rewriting")
    options = parser.parse_args()
    seeds = json.loads(SEEDS.read_text(encoding="utf-8"))
    approaches = APPROACHES.read_bytes().decode("utf-8")
    catalog = CATALOG.read_bytes().decode("utf-8")
    skull, skin, auricles = _exterior_skull(), _skin(), _auricles()
    projected_approaches, minimum_clearance = _replace_approaches(
        approaches, seeds["approaches"], skin, skull, auricles)
    updates = [
        (APPROACHES, approaches, projected_approaches),
        (CATALOG, catalog, _replace_landmarks(catalog, seeds["landmarks"], skull)),
    ]
    for path, previous, projected in updates:
        if options.check and projected != previous:
            raise SystemExit(f"Overlay projection differs from {path.name}")
        if not options.check and projected != previous:
            path.write_bytes(projected.encode("utf-8"))
    variant_count = sum(len(approach["incisionVariants"]) for approach in seeds["approaches"].values())
    print(f"PASS surface projection: {len(seeds['approaches'])} approaches, {variant_count} incision variants and "
          f"{len(seeds['landmarks'])} skull landmarks. Minimum ear clearance: {minimum_clearance:.3f} mm.")


if __name__ == "__main__":
    main()
