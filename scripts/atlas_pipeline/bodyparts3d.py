"""Build the four BodyParts3D assets from the local STL cache."""

import numpy as np
import trimesh
from fast_simplification import simplify
from scipy.interpolate import PchipInterpolator
from trimesh.intersections import slice_faces_plane

from atlas_spec import BODY_PARTS_TO_RAS, CACHE

FOLDER = CACHE / "bodyparts3d"
VAULT = (52734, 52788, 52789, 52738, 52739, 52735)
BASE = (52736, 52740, 52892, 52893, 53649, 53650, 53647, 53648, 53645,
        53646, 9710, 53655, 53656, 52748)
CERVICAL = (12519, 12520, 12521, 12522, 25058, 13896, 13897)
STL_TRIANGLE = np.dtype([("normal", "<f4", (3,)), ("vertices", "<f4", (3, 3)), ("attribute", "<u2")])


def _load_bone(identifier):
    return trimesh.load_mesh(FOLDER / f"FMA{identifier}.stl")


def _verify_axes(bones):
    comparisons = ((52788, 52789, 0, -1), (52734, 52735, 1, -1), (52788, 12519, 2, 1))
    for identifier in dict.fromkeys(part for pair in comparisons for part in pair[:2]):
        mesh = bones[identifier]
        print(f"FMA{identifier} STL bounds {mesh.bounds.round(3).tolist()}, "
              f"surface centroid {mesh.centroid.round(3).tolist()}", flush=True)
    for first, second, axis, sign in comparisons:
        if sign * (bones[first].centroid[axis] - bones[second].centroid[axis]) <= 0:
            raise ValueError(f"Unexpected BodyParts3D STL orientation on {'XYZ'[axis]}")


def _decimate(mesh, target):
    if len(mesh.faces) <= target:
        return mesh
    for count in (target, int(target * .94), int(target * .88)):
        for aggression in (5, 6, 7, 8, 9):
            vertices, faces = simplify(
                np.asarray(mesh.vertices), np.asarray(mesh.faces), target_count=count, agg=aggression,
            )
            reduced = trimesh.Trimesh(vertices=vertices, faces=faces, process=False)
            if not reduced.is_watertight:
                reduced = _repair_collapses(reduced)
            trimesh.repair.fix_normals(reduced, multibody=True)
            if reduced.is_volume and len(reduced.faces) <= target:
                return reduced
    print(f"Retained {len(mesh.faces):,} source faces to preserve a closed component.", flush=True)
    return mesh


def _repair_collapses(mesh):
    # Remove collapsed, zero-thickness fins, then separate fans that share a
    # pinched edge so each fan keeps its own winding and vertex normals.
    mesh.update_faces(trimesh.grouping.group_rows(np.sort(mesh.faces, axis=1), require_count=1))
    counts = np.bincount(mesh.edges_unique_inverse)
    pinches = np.unique(mesh.edges_unique[counts > 2])
    vertices = list(mesh.vertices)
    faces = mesh.faces.copy()
    for vertex in pinches:
        adjacent = mesh.face_adjacency[(mesh.face_adjacency_edges == vertex).any(axis=1)]
        incident = np.flatnonzero((mesh.faces == vertex).any(axis=1))
        fans = trimesh.graph.connected_components(adjacent, nodes=incident)
        for fan in fans[1:]:
            faces[fan] = np.where(faces[fan] == vertex, len(vertices), faces[fan])
            vertices.append(mesh.vertices[vertex])
    repaired = trimesh.Trimesh(vertices=vertices, faces=faces, process=False)
    repaired.remove_unreferenced_vertices()
    return repaired


def _merge_bones(bones, identifiers, target):
    # Keep each bone closed and budget triangles in proportion to its input detail.
    fraction = target / sum(len(bones[identifier].faces) for identifier in identifiers)
    return trimesh.util.concatenate([
        _decimate(bones[identifier], max(4, int(len(bones[identifier].faces) * fraction) // 2 * 2))
        for identifier in identifiers
    ])


def _cross(a, b):
    return a[..., 0] * b[..., 1] - a[..., 1] * b[..., 0]


def _triangulate_rim(vertices, rim):
    # Ear clipping preserves a concave planar rim without introducing new boundary vertices.
    xy = vertices[:, :2]
    sign = np.sign(np.sum(_cross(xy[rim], xy[np.roll(rim, -1)])))
    rim = list(rim)
    triangles = []
    while len(rim) > 3:
        for i, tip in enumerate(rim):
            previous, following = rim[i - 1], rim[(i + 1) % len(rim)]
            a, b, c = xy[[previous, tip, following]]
            if sign * _cross(b - a, c - a) <= 1e-10:
                continue
            others = xy[[vertex for vertex in rim if vertex not in (previous, tip, following)]]
            inside = ((sign * _cross(b - a, others - a) >= -1e-10)
                      & (sign * _cross(c - b, others - b) >= -1e-10)
                      & (sign * _cross(a - c, others - c) >= -1e-10))
            if not inside.any():
                triangles.append([previous, tip, following])
                rim.pop(i)
                break
        else:
            raise ValueError("Neck rim could not be triangulated")
    return triangles + [rim]


def _boundary_rims(mesh, height):
    boundary_edges = trimesh.grouping.group_rows(mesh.edges_sorted, require_count=1)
    edges = mesh.edges[boundary_edges].reshape(-1, 2)
    if not np.allclose(mesh.vertices[edges, 2], height, rtol=0, atol=1e-5):
        raise ValueError("Mesh has a boundary away from the slicing plane")
    successor = {b: a for a, b in edges}
    while successor:
        start = next(iter(successor))
        rim = [start]
        next_vertex = successor.pop(start)
        while next_vertex != start:
            rim.append(next_vertex)
            next_vertex = successor.pop(next_vertex)
        yield np.array(rim)


def _cap_neck(mesh, cut_z):
    caps = [_triangulate_rim(mesh.vertices, rim) for rim in _boundary_rims(mesh, cut_z)]
    mesh.faces = np.vstack([mesh.faces, *caps])
    if not mesh.is_volume:
        raise ValueError("Capped BodyParts3D skin is not a closed outward-facing volume")
    return mesh


def extend_medulla(mesh):
    """Continue the inferior medulla as one surface through the measured canal."""
    if mesh.bounds[0, 2] < -160:
        return mesh
    height = -65.
    vertices, faces, _ = slice_faces_plane(mesh.vertices, mesh.faces, [0, 0, 1], [0, 0, height])
    upper = trimesh.Trimesh(vertices=vertices, faces=faces)
    rim, = _boundary_rims(upper, height)
    original = upper.vertices[rim, :2]
    low, high = original.min(axis=0), original.max(axis=0)
    center = (low + high) / 2
    half_width = (high - low) / 2
    # Centers lie on sections through the occipital opening, C1, C2, C3, and C4.
    depth = [0, 7, 17, 39, 63, 80, 100, 109]
    sections = np.array([
        [*center, *half_width],
        [.65, -41.5, 7.3, 6.4],
        [.50, -42.0, 6.4, 5.1],
        [.55, -38.4, 5.7, 4.5],
        [.45, -39.6, 5.1, 4.0],
        [.25, -37.5, 5.0, 3.8],
        [.25, -38.2, 4.9, 3.6],
        [.25, -38.2, 4.9, 3.6],
    ])
    levels = np.arange(1., depth[-1] + 1.)
    profile = PchipInterpolator(depth, sections)(levels)
    outline = (original - center) / half_width
    xy = profile[:, None, :2] + outline * profile[:, None, 2:]
    z = np.broadcast_to((height - levels)[:, None, None], (*xy.shape[:2], 1))
    vertices = np.vstack((upper.vertices, np.concatenate((xy, z), axis=2).reshape(-1, 3)))
    rings = np.vstack((rim, np.arange(len(upper.vertices), len(vertices)).reshape(-1, len(rim))))
    a, b = rings[:-1].ravel(), np.roll(rings[:-1], -1, axis=1).ravel()
    c, d = np.roll(rings[1:], -1, axis=1).ravel(), rings[1:].ravel()
    sides = np.vstack((np.column_stack((a, b, c)), np.column_stack((a, c, d))))
    cap = _triangulate_rim(vertices, rings[-1])
    joined = trimesh.Trimesh(vertices=vertices, faces=np.vstack((upper.faces, sides, cap)), process=False)
    trimesh.repair.fix_normals(joined, multibody=True)
    if not joined.is_volume:
        raise ValueError("Medulla–cervical cord transition is open")
    return joined


def _skin(cut_z):
    scale_z, translate_z = BODY_PARTS_TO_RAS[2][2:]
    cut_stl = (cut_z - translate_z) / scale_z
    # Binary STL has an 80-byte header and a four-byte triangle count. Read only
    # head and neck triangles into the working mesh before splitting components.
    triangles = np.memmap(FOLDER / "FMA7163.stl", mode="r", offset=84, dtype=STL_TRIANGLE)["vertices"]
    head = triangles[triangles[:, :, 2].max(axis=1) >= cut_stl]
    mesh = trimesh.Trimesh(vertices=head.reshape(-1, 3), faces=np.arange(3 * len(head)).reshape(-1, 3))
    mesh.apply_transform(BODY_PARTS_TO_RAS)
    vertices, faces, _ = slice_faces_plane(mesh.vertices, mesh.faces, [0, 0, 1], [0, 0, cut_z])
    clipped = trimesh.Trimesh(vertices=vertices, faces=faces)
    # In this STL the inward-facing shell has more triangles than the exterior.
    # Signed volume remains meaningful here because the open rim lies in Z=constant.
    shells = clipped.split(only_watertight=False, repair=False)
    outer = max((shell for shell in shells if shell.volume > 0), key=lambda shell: shell.area)
    print(f"BodyParts3D skin: retained exterior ({len(outer.faces):,} faces), discarded "
          f"{len(shells) - 1} shells/fragments, neck cut Z {cut_z:.3f} mm", flush=True)
    outer = _cap_neck(outer, cut_z)
    if len(outer.faces) < 18_000:
        # Subdivide the coarse exterior before fitting the export face budget.
        outer = outer.subdivide()
    outer = _decimate(outer, 18_500)
    if outer.bounds[0, 2] < cut_z - 1e-5:
        # The quadric solver can move boundary-adjacent triangles slightly below the cut.
        outer.vertices[:, 2] = np.maximum(outer.vertices[:, 2], cut_z)
    return outer


def _ears():
    mesh = trimesh.load(FOLDER / "FMA52780.stl", force="mesh")
    mesh.apply_transform(BODY_PARTS_TO_RAS)
    trimesh.repair.fix_normals(mesh, multibody=True)
    parts = [part for part in mesh.split(only_watertight=False) if len(part.faces) > 500]
    decimated = [_decimate(part, 2_500) for part in parts]
    combined = trimesh.util.concatenate(decimated)
    trimesh.repair.fix_normals(combined, multibody=True)
    print(f"BodyParts3D ears: {len(parts)} auricles ({len(combined.faces):,} faces)", flush=True)
    return combined


def build_body_parts():
    bones = {identifier: _load_bone(identifier) for identifier in (*VAULT, *BASE, *CERVICAL)}
    _verify_axes(bones)
    for mesh in bones.values():
        mesh.apply_transform(BODY_PARTS_TO_RAS)
        trimesh.repair.fix_normals(mesh, multibody=True)
    cut_z = float(bones[12522].bounds[0, 2] - 12)
    print(f"BodyParts3D STL to MNI152 RAS+: {BODY_PARTS_TO_RAS}", flush=True)
    return {
        "skull_vault": {"Calvaria": _merge_bones(bones, VAULT, 33_500)},
        "skull_base": {"Cranial base and face": _merge_bones(bones, BASE, 30_000)},
        "cervical_spine": {"C1–C4 and intervertebral disks": _merge_bones(bones, CERVICAL, 17_000)},
        "skin_head_neck": {"Outer head and neck": _skin(cut_z), "Bilateral auricles": _ears()},
    }, cut_z
