"""Project authored overlay seeds onto the current, exported RAS surfaces."""

import argparse
import json
import re

import numpy as np
from scipy.interpolate import CubicSpline
import trimesh

from atlas_spec import ATLAS, ROOT
from geometry import load_ras_meshes
from surface_queries import closest_point, radial_hits

SEEDS = ROOT / "scripts" / "atlas_pipeline" / "overlay_seeds.json"
APPROACHES = ROOT / "src" / "data" / "approaches.ts"
CATALOG = ROOT / "src" / "data" / "anatomyCatalog.ts"
BONE_FIELDS = {"boneFlapRas", "burrHolesRas", "defaultEntryRas"}
INCISION_FIELDS = {"pointsRas", "secondaryPointsRas"}
MAX_FLAP_VERTICES = 44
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


def _arc_lengths(points):
    return np.r_[0., np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))]


def _resample(points, arc, distances):
    return np.column_stack([np.interp(distances, arc, axis) for axis in points.T])


def _sample_incision(seeds, junction_index=None):
    seeds = np.asarray(seeds, dtype=float)
    distance = _arc_lengths(seeds)
    dense_distance = np.unique(np.r_[np.linspace(0, distance[-1], int(np.ceil(distance[-1])) + 1), distance])
    dense = (CubicSpline(distance, seeds, bc_type="natural")(dense_distance)
             if len(seeds) >= 3 else _resample(seeds, distance, dense_distance))
    arc = _arc_lengths(dense)
    # Split the arc-length grid at the authored T-bar junction so it lands
    # on a vertex without introducing a short segment on either side.
    breaks = [0., arc[-1]]
    if junction_index is not None:
        breaks.insert(1, arc[np.searchsorted(dense_distance, distance[junction_index])])
    intervals = [np.linspace(start, end, max(1, int(np.round((end - start) / 4.5))) + 1)[:-1]
                 for start, end in zip(breaks[:-1], breaks[1:])]
    samples = _resample(dense, arc, np.concatenate(intervals + [breaks[-1:]]))
    samples[[0, -1]] = seeds[[0, -1]]
    junction = None
    if junction_index is not None:
        junction = len(intervals[0])
        samples[junction] = seeds[junction_index]
    return samples, junction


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


def _project_incision(skin, seeds, junction_index=None, endpoint=None):
    samples, junction = _sample_incision(seeds, junction_index)
    projected = np.asarray(_project(skin, samples, 1.5))
    if endpoint is not None:
        projected[-1] = endpoint
    # Average the neighbors once, keeping the endpoints and shared vertex fixed.
    interior = np.arange(1, len(projected) - 1)
    if junction is not None:
        interior = interior[interior != junction]
    if len(interior):
        smoothed = .5 * projected[interior] + .25 * (projected[interior - 1] + projected[interior + 1])
        projected[interior] = _project(skin, smoothed, 1.5)
    shared = projected[junction].tolist() if junction is not None else None
    # A deep seed near a concavity can jump between two exterior regions.
    # Fill those gaps with additional samples projected along the surface.
    for _ in range(5):
        steps = np.linalg.norm(np.diff(projected, axis=0), axis=1)
        gaps = np.flatnonzero(steps > 7.)
        if not len(gaps):
            return projected.tolist(), shared
        midpoint = (projected[gaps] + projected[gaps + 1]) / 2
        inserts = _project(skin, midpoint, 1.5)
        projected = np.insert(projected, gaps + 1, inserts, axis=0)
    if np.any(np.linalg.norm(np.diff(projected, axis=0), axis=1) > 7.):
        raise ValueError("Incision could not be sampled continuously on the skin")
    return projected.tolist(), shared


def _project_bone_flap(skull, seeds):
    if not seeds:
        return []
    closed = np.asarray([*seeds, seeds[0]], dtype=float)
    distance = _arc_lengths(closed)
    spline = CubicSpline(distance, closed, bc_type="periodic")
    dense = spline(np.linspace(0, distance[-1], int(np.ceil(distance[-1] * 2)) + 1))
    arc = _arc_lengths(dense)
    vertex_count = int(np.clip(np.ceil(arc[-1] / 5.), 24, 36))
    # Measure spacing after draping the spline over the skull. Project the
    # resampled vertices again because interpolation can cross the surface.
    probes = _resample(dense, arc, np.linspace(0, arc[-1], vertex_count * 3 + 1))
    surface = np.asarray(_project(skull, probes, .5))
    arc = _arc_lengths(surface)
    samples = _resample(surface, arc, np.linspace(0, arc[-1], vertex_count, endpoint=False))
    projected = np.asarray(_project(skull, samples, .5))
    # The renderer connects vertices with chords. Refine spans that cross a
    # bony ridge while keeping the uniform sampling on the rest of the outline.
    fractions = np.linspace(.1, .9, 9)[None, :, None]
    while len(projected) < MAX_FLAP_VERTICES:
        edges = np.roll(projected, -1, axis=0) - projected
        probes = projected[:, None, :] + edges[:, None, :] * fractions
        flat = probes.reshape(-1, 3)
        nearest, distance, faces = closest_point(skull, flat)
        side = np.einsum("ij,ij->i", flat - nearest, skull.face_normals[faces])
        gaps = np.where(side < 0, -distance, distance).reshape(probes.shape[:2])
        edges_at_risk, probe_indices = np.nonzero(gaps < -.05)
        if not len(edges_at_risk):
            break
        candidates = np.asarray(_project(skull, probes[edges_at_risk, probe_indices], .5))
        # A probe can snap back to a bounding ridge vertex. Use a distinct
        # sample from the same span when the deepest probe snaps to an endpoint.
        before = projected[edges_at_risk]
        after = projected[(edges_at_risk + 1) % len(projected)]
        separated = ((np.linalg.norm(candidates - before, axis=1) > .25)
                     & (np.linalg.norm(candidates - after, axis=1) > .25))
        if not separated.any():
            break
        order = np.argsort(gaps[edges_at_risk, probe_indices], kind="stable")
        order = order[separated[order]]
        _, first = np.unique(edges_at_risk[order], return_index=True)
        selected = order[np.sort(first)[:MAX_FLAP_VERTICES - len(projected)]]
        projected = np.insert(projected, edges_at_risk[selected] + 1, candidates[selected], axis=0)
    if np.any(np.linalg.norm(projected - np.roll(projected, 1, axis=0), axis=1) < .001):
        raise ValueError("Bone flap projection contains coincident vertices")
    return projected.tolist()


def _max_turn(points):
    segments = np.diff(points, axis=0)
    lengths = np.linalg.norm(segments, axis=1)
    if np.any(lengths < 1e-5):
        raise ValueError("Incision contains coincident vertices")
    directions = segments / lengths[:, None]
    cosines = np.einsum("ij,ij->i", directions[:-1], directions[1:])
    return np.degrees(np.arccos(np.clip(cosines, -1., 1.))).max(initial=0.)


def _format_points(points, newline, indent):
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
    turns = {}
    flap_counts = {}
    for i in range(1, len(entries), 2):
        identifier = entries[i]
        fields = seeds[identifier]
        if identifier in seen or fields.keys() != BONE_FIELDS | {"incisionVariants"}:
            raise ValueError(f"Unexpected approach overlay fields for {identifier}")
        try:
            bone = {
                "boneFlapRas": _project_bone_flap(skull, fields["boneFlapRas"]),
                "burrHolesRas": _project(skull, fields["burrHolesRas"], .5),
            }
        except ValueError as error:
            raise ValueError(f"{identifier}: {error}") from error
        flap_counts[identifier] = len(bone["boneFlapRas"])
        entry_mesh = _piriform_aperture() if identifier == "endoscopic-endonasal" else skull
        bone["defaultEntryRas"] = _project(entry_mesh, fields["defaultEntryRas"], .5)
        body = _replace_fields(entries[i + 1], bone, BONE_FIELDS,
                               lambda points, indent: _format_points(points, newline, indent)
                               if len(points) > 3 else json.dumps(points))
        variants = VARIANT.split(body)
        variant_ids = variants[1::2]
        variant_seeds = fields["incisionVariants"]
        if len(variant_ids) != len(variant_seeds) or set(variant_ids) != variant_seeds.keys():
            raise ValueError(f"Incision variants differ from saved seeds for {identifier}")
        projected = [variants[0]]
        for variant, content in zip(variant_ids, variants[2::2]):
            try:
                controls = variant_seeds[variant]
                junction_index = None
                if variant == "trauma-kempe":
                    t_end = controls["secondaryPointsRas"][-1]
                    internal_controls = controls["pointsRas"][1:-1]
                    if t_end not in internal_controls:
                        raise ValueError("The authored Kempe T-bar must meet an interior primary control")
                    junction_index = internal_controls.index(t_end) + 1
                primary, junction = _project_incision(skin, controls["pointsRas"], junction_index)
                incisions = {"pointsRas": primary}
                if "secondaryPointsRas" in controls:
                    secondary, _ = _project_incision(skin, controls["secondaryPointsRas"], endpoint=junction)
                    incisions["secondaryPointsRas"] = secondary
                if variant == "trauma-kempe":
                    if incisions["secondaryPointsRas"][-1] != junction or junction not in primary[1:-1]:
                        raise ValueError("The Kempe T-bar must end at an interior vertex of the primary incision")
                    kempe_junction = junction
                if variant == "pterional-mini":
                    mini_length = _arc_lengths(primary)[-1]
                    if not 52. <= mini_length <= 68.:
                        raise ValueError(f"{mini_length:.3f} mm projected length, requires 52 to 68 mm")
                turn = max(_max_turn(points) for points in incisions.values())
                if turn >= 90.:
                    raise ValueError(f"{turn:.1f} degree adjacent turn forms a kink")
                turns[variant] = turn
                content = _replace_fields(content, incisions, INCISION_FIELDS,
                                          lambda points, indent: _format_points(points, newline, indent))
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
    return updated, minimum_clearance, turns, flap_counts, mini_length, kempe_junction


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
    projected_approaches, minimum_clearance, turns, flap_counts, mini_length, kempe_junction = _replace_approaches(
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
    print(f"Maximum adjacent incision turn: {max(turns.values()):.1f} degrees "
          f"({max(turns, key=turns.get)}).")
    print("Incision turns (degrees): " + ", ".join(f"{key}={value:.1f}" for key, value in turns.items()))
    print(f"Pterional-mini arc length: {mini_length:.3f} mm.")
    print(f"PASS Kempe T-bar: exact shared interior vertex {kempe_junction} mm RAS.")
    print("Bone flap vertex counts: " + ", ".join(f"{key}={value}" for key, value in flap_counts.items()))


if __name__ == "__main__":
    main()
