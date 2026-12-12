"""Construct closed meshes in RAS millimeters."""

import numpy as np
import trimesh
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.sparse import csr_matrix
from skimage.measure import marching_cubes

from atlas_spec import RAS_TO_THREE


def bake_vertex_ao(mesh, strength=0.42, warm_tint=(0.86, 0.80, 0.72)):
    """Bake linear RGB modulation from inward Laplacian height on an outward mesh."""
    vertices = np.asarray(mesh.vertices)
    u, v = mesh.edges_unique.T
    sources, neighbors = np.r_[u, v], np.r_[v, u]
    degree = np.bincount(sources, minlength=len(vertices))
    adjacency = csr_matrix(
        (1.0 / degree[sources], (sources, neighbors)), shape=(len(vertices), len(vertices)),
    )
    edge_length = np.linalg.norm(vertices[u] - vertices[v], axis=1)
    mean_length = np.bincount(sources, weights=np.tile(edge_length, 2), minlength=len(vertices))
    mean_length /= np.maximum(degree, 1)
    height = np.einsum("ij,ij->i", vertices - adjacency @ vertices, mesh.vertex_normals)
    concavity = np.maximum(-height, 0) / np.maximum(mean_length, 1e-12)
    concavity[degree == 0] = 0
    for _ in range(3):
        concavity = 0.5 * (concavity + adjacency @ concavity)

    # A high percentile limits the influence of isolated sharp mesh artifacts.
    reference = max(float(np.quantile(concavity, 0.97)) if len(vertices) else 0.0, 0.025)
    depth = np.clip(concavity / reference, 0, 1)
    depth = depth * depth * (3 - 2 * depth)
    tint = 1 - 0.45 * depth[:, None] ** 2 * (1 - np.asarray(warm_tint))
    rgb = (1 - strength * depth[:, None]) * tint
    rgba = np.column_stack((np.rint(255 * rgb).astype(np.uint8), np.full(len(vertices), 255, np.uint8)))
    mesh.visual = trimesh.visual.ColorVisuals(mesh=mesh, vertex_colors=rgba)
    return mesh


def load_ras_meshes(path):
    """Restore each positioned GLB mesh to RAS millimeters."""
    scene = trimesh.load_scene(path, process=False)
    to_ras = np.linalg.inv(RAS_TO_THREE)
    parts = {}
    for node in scene.graph.nodes_geometry:
        transform, geometry = scene.graph[node]
        orig = scene.geometry[geometry]
        cached_normals = orig._cache.cache.get("vertex_normals")
        stored_normals = np.array(cached_normals, dtype=float) if cached_normals is not None else None
        mesh = orig.copy()
        mat = to_ras @ transform
        mesh.apply_transform(mat)
        if stored_normals is not None and len(stored_normals) == len(mesh.vertices):
            inv_mat3 = np.linalg.inv(mat[:3, :3])
            transformed = stored_normals @ inv_mat3
            transformed /= np.maximum(np.linalg.norm(transformed, axis=1, keepdims=True), 1e-12)
            mesh.vertex_normals = transformed
        parts[node] = mesh
    return parts


def ellipsoid(center, radii, tilt_yz=0):
    mesh = trimesh.creation.icosphere(subdivisions=3)
    mesh.vertices *= radii
    mesh.apply_transform(trimesh.transformations.rotation_matrix(np.deg2rad(tilt_yz), [1, 0, 0]))
    mesh.apply_translation(center)
    return mesh


def _mesh(vertices, faces):
    return trimesh.Trimesh(vertices=vertices, faces=faces, process=False)


def _quads(a, b, c, d):
    return np.column_stack((a, b, c, a, c, d)).reshape(-1, 3)


def tube(points, radii, *, sides=12, aspect=1.0, closed=False):
    """Sweep a tapered tube in a parallel-transport frame along a cubic spline."""
    points = np.asarray(points, dtype=float)
    if closed:
        points = np.vstack((points, points[0]))
    distance = np.r_[0, np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))]
    path = CubicSpline(distance, points, bc_type="periodic" if closed else "natural")
    steps = max(12, int(np.ceil(distance[-1] / 1.3)))
    samples = np.linspace(0, distance[-1], steps + int(not closed), endpoint=not closed)
    centers = path(samples)
    tangents = path(samples, 1)
    tangents /= np.linalg.norm(tangents, axis=1)[:, None]
    normal = np.eye(3)[np.argmin(np.abs(tangents[0]))]
    normals = []
    for tangent in tangents:
        normal = normal - np.dot(normal, tangent) * tangent
        normal /= np.linalg.norm(normal)
        normals.append(normal)
    normals = np.asarray(normals)
    binormals = np.cross(tangents, normals)
    if closed:
        # Distribute any frame twist so the last ring joins the first smoothly.
        end_normal = normals[-1] - np.dot(normals[-1], tangents[0]) * tangents[0]
        angle = np.arctan2(end_normal @ binormals[0], end_normal @ normals[0])
        correction = -angle * samples / distance[-1]
        normals = normals * np.cos(correction[:, None]) + binormals * np.sin(correction[:, None])
        binormals = np.cross(tangents, normals)
    radius = np.asarray(radii)
    radius = np.full(len(samples), radius) if radius.ndim == 0 else PchipInterpolator(distance, radius)(samples)
    angles = np.arange(sides) * (2 * np.pi / sides)
    offsets = normals[:, None] * np.cos(angles)[None, :, None]
    offsets += aspect * binormals[:, None] * np.sin(angles)[None, :, None]
    vertices = (centers[:, None] + radius[:, None, None] * offsets).reshape(-1, 3)
    rings = np.arange(len(vertices)).reshape(-1, sides)
    following = np.roll(rings, -1, axis=1)
    count = len(rings) if closed else len(rings) - 1
    faces = _quads(
        rings[:count].ravel(), following[:count].ravel(),
        np.roll(following, -1, axis=0)[:count].ravel(),
        np.roll(rings, -1, axis=0)[:count].ravel(),
    )
    if not closed:
        first, last = len(vertices), len(vertices) + 1
        faces = np.vstack((faces,
                           np.column_stack((np.full(sides, first), following[0], rings[0])),
                           np.column_stack((np.full(sides, last), rings[-1], following[-1]))))
        vertices = np.vstack((vertices, centers[0], centers[-1]))
    return _mesh(vertices, faces)


def segmented_tube(segment_defs, *, sides=16, aspect=1.0):
    """Sweep one C2-continuous master spline and split into vertex-matched closed segments.

    Each entry in `segment_defs` is `(name, radii, points)`, where adjacent segments share
    their exact junction point and boundary radius. Every exported segment shares identical
    junction ring vertices and smooth outward boundary normals across the seam.
    """
    all_points = []
    all_radii = []
    junc_ctrl = [0]
    for name, radii, points in segment_defs:
        pts_arr = np.asarray(points, dtype=float)
        rad_arr = np.broadcast_to(np.asarray(radii, dtype=float), (len(pts_arr),)).astype(float)
        if not all_points:
            all_points.extend(pts_arr.tolist())
            all_radii.extend(rad_arr.tolist())
        else:
            if not np.allclose(all_points[-1], pts_arr[0], atol=1e-6):
                raise ValueError(f"{name}: start point {pts_arr[0]} does not match previous end {all_points[-1]}")
            all_points.extend(pts_arr[1:].tolist())
            all_radii.extend(rad_arr[1:].tolist())
        junc_ctrl.append(len(all_points) - 1)

    all_points = np.asarray(all_points, dtype=float)
    all_radii = np.asarray(all_radii, dtype=float)
    distance = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(all_points, axis=0), axis=1))]
    path = CubicSpline(distance, all_points, bc_type="natural")
    radius_spline = PchipInterpolator(distance, all_radii)

    samples = []
    ring_bounds = [0]
    for seg_i in range(len(segment_defs)):
        s0, s1 = distance[junc_ctrl[seg_i]], distance[junc_ctrl[seg_i + 1]]
        n = max(6, int(np.ceil((s1 - s0) / 1.1)))
        seg_s = np.linspace(s0, s1, n + 1)
        samples.extend(seg_s.tolist() if seg_i == 0 else seg_s[1:].tolist())
        ring_bounds.append(len(samples) - 1)

    samples = np.asarray(samples, dtype=float)
    centers = path(samples)
    d1 = path(samples, 1)
    d2 = path(samples, 2)
    speed = np.linalg.norm(d1, axis=1)
    tangents = d1 / speed[:, None]
    kappa = np.linalg.norm(np.cross(d1, d2), axis=1) / np.maximum(speed ** 3, 1e-9)
    radii = radius_spline(samples)
    if np.any(kappa * radii >= 0.99):
        worst = int(np.argmax(kappa * radii))
        raise ValueError(f"segmented_tube self-fold risk at s={samples[worst]:.2f}mm (R={1/kappa[worst]:.2f} < r={radii[worst]:.2f})")

    normal = np.eye(3)[np.argmin(np.abs(tangents[0]))]
    normals = []
    for tangent in tangents:
        normal = normal - np.dot(normal, tangent) * tangent
        normal /= np.linalg.norm(normal)
        normals.append(normal)
    normals = np.asarray(normals)
    binormals = np.cross(tangents, normals)

    angles = np.arange(sides) * (2 * np.pi / sides)
    unit_offsets = normals[:, None] * np.cos(angles)[None, :, None]
    unit_offsets += aspect * binormals[:, None] * np.sin(angles)[None, :, None]
    ring_verts = centers[:, None] + radii[:, None, None] * unit_offsets

    # Compute smooth outward normals along the unified open sleeve so end-cap seams never crease.
    n_all = len(samples)
    all_rings = np.arange(n_all * sides).reshape(n_all, sides)
    all_follow = np.roll(all_rings, -1, axis=1)
    sleeve_faces = _quads(
        all_rings[:-1].ravel(),
        all_rings[1:].ravel(),
        all_follow[1:].ravel(),
        all_follow[:-1].ravel(),
    )
    sleeve = _mesh(ring_verts.reshape(-1, 3), sleeve_faces)
    sleeve_normals = np.asarray(sleeve.vertex_normals, dtype=float)
    if np.sum(sleeve_normals * unit_offsets.reshape(-1, 3)) < 0:
        sleeve_normals = -sleeve_normals
    sleeve_normals = sleeve_normals.reshape(n_all, sides, 3)

    meshes = {}
    for seg_i, (name, _, _) in enumerate(segment_defs):
        r0, r1 = ring_bounds[seg_i], ring_bounds[seg_i + 1]
        seg_count = r1 - r0 + 1
        sub_ring_verts = ring_verts[r0:r1 + 1].reshape(-1, 3)
        rings = np.arange(seg_count * sides).reshape(seg_count, sides)
        following = np.roll(rings, -1, axis=1)
        faces = _quads(
            rings[:-1].ravel(),
            following[:-1].ravel(),
            following[1:].ravel(),
            rings[1:].ravel(),
        )
        first, last = len(sub_ring_verts), len(sub_ring_verts) + 1
        faces = np.vstack((
            faces,
            np.column_stack((np.full(sides, first), following[0], rings[0])),
            np.column_stack((np.full(sides, last), rings[-1], following[-1])),
        ))
        vertices = np.vstack((sub_ring_verts, centers[r0], centers[r1]))
        seg_mesh = _mesh(vertices, faces)
        trimesh.repair.fix_normals(seg_mesh, multibody=True)
        seg_normals = np.vstack((
            sleeve_normals[r0:r1 + 1].reshape(-1, 3),
            -tangents[r0],
            tangents[r1],
        ))
        seg_mesh.metadata["smooth_vertex_normals"] = seg_normals
        meshes[name] = seg_mesh
    return meshes


def loft_sheet(surface, thickness, axis):
    """Give a rectangular parametric sheet thickness and close its perimeter."""
    index = np.arange(np.prod(surface.shape[:2])).reshape(surface.shape[:2])
    front = _quads(index[:-1, :-1].ravel(), index[:-1, 1:].ravel(),
                   index[1:, 1:].ravel(), index[1:, :-1].ravel())
    edge = np.r_[index[0, :], index[1:, -1], index[-1, -2::-1], index[-2:0:-1, 0]]
    following = np.roll(edge, -1)
    count = index.size
    rim = _quads(edge, edge + count, following + count, following)
    vertices = surface.reshape(-1, 3)
    offset = np.eye(3)[axis] * thickness / 2
    return _mesh(np.vstack((vertices + offset, vertices - offset)),
                 np.vstack((front, front[:, ::-1] + count, rim)))


def loft_annular_sheet(surface, thickness, axis=2):
    """Give a closed-loop annular parametric sheet thickness (closed along axis 0)."""
    n_u, n_v = surface.shape[:2]
    index = np.arange(n_u * n_v).reshape(n_u, n_v)
    next_u = (np.arange(n_u) + 1) % n_u
    top = _quads(
        index[:, :-1].ravel(),
        index[next_u, :-1].ravel(),
        index[next_u, 1:].ravel(),
        index[:, 1:].ravel(),
    )
    count = index.size
    outer_edge = index[:, -1]
    outer_next = index[next_u, -1]
    outer_rim = _quads(outer_edge, outer_edge + count, outer_next + count, outer_next)
    inner_edge = index[:, 0]
    inner_next = index[next_u, 0]
    inner_rim = _quads(inner_edge, inner_next, inner_next + count, inner_edge + count)
    vertices = surface.reshape(-1, 3)
    offset = np.eye(3)[axis] * thickness / 2
    return _mesh(
        np.vstack((vertices + offset, vertices - offset)),
        np.vstack((top, top[:, ::-1] + count, outer_rim, inner_rim)),
    )


def field_mesh(field, origin, spacing, level=0):
    vertices, faces, _, _ = marching_cubes(
        field, level, spacing=tuple(spacing), allow_degenerate=False,
    )
    return _mesh(vertices + origin, faces)


def vertical_z_bounds(mesh, xy_points):
    """Return min/max Z intersections of vertical lines at XY points against mesh triangles."""
    xy_points = np.asarray(xy_points, dtype=float)
    tri = mesh.triangles
    tmin = tri[:, :, :2].min(axis=1)
    tmax = tri[:, :, :2].max(axis=1)
    v0 = tri[:, 0]
    e1 = tri[:, 1] - v0
    e2 = tri[:, 2] - v0
    det = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]
    good = np.abs(det) > 1e-12
    tmin, tmax, v0, e1, e2, det = tmin[good], tmax[good], v0[good], e1[good], e2[good], det[good]
    z_min = np.full(len(xy_points), np.nan)
    z_max = np.full(len(xy_points), np.nan)
    eps_x, eps_y = 1.23e-5, -2.34e-5
    for i, (px, py) in enumerate(xy_points):
        px += eps_x
        py += eps_y
        mask = (px >= tmin[:, 0]) & (px <= tmax[:, 0]) & (py >= tmin[:, 1]) & (py <= tmax[:, 1])
        if not mask.any():
            continue
        dx = px - v0[mask, 0]
        dy = py - v0[mask, 1]
        inv_d = 1.0 / det[mask]
        u = (dx * e2[mask, 1] - dy * e2[mask, 0]) * inv_d
        v = (e1[mask, 0] * dy - e1[mask, 1] * dx) * inv_d
        ok = (u >= 0.0) & (v >= 0.0) & (u + v <= 1.0)
        if ok.any():
            zh = v0[mask, 2][ok] + u[ok] * e1[mask, 2][ok] + v[ok] * e2[mask, 2][ok]
            z_min[i] = float(zh.min())
            z_max[i] = float(zh.max())
    return z_min, z_max


def stencil_z_bounds(mesh, xy_points, radius=0.55, mode="min"):
    """Sample conservative min or max Z over a 5-point XY stencil."""
    xy_points = np.asarray(xy_points, dtype=float)
    vals = []
    for dx, dy in ((0.0, 0.0), (radius, 0.0), (-radius, 0.0), (0.0, radius), (0.0, -radius)):
        zmin, zmax = vertical_z_bounds(mesh, xy_points + np.array([dx, dy]))
        vals.append(zmin if mode == "min" else zmax)
    stacked = np.vstack(vals)
    valid = np.any(np.isfinite(stacked), axis=0)
    out = np.full(len(xy_points), np.nan)
    if mode == "min":
        out[valid] = np.nanmin(stacked[:, valid], axis=0)
    else:
        out[valid] = np.nanmax(stacked[:, valid], axis=0)
    return out


def fast_contains(obs_mesh, points):
    """Exact vectorized +Z ray-parity inside test bounded by mesh AABB."""
    points = np.asarray(points, dtype=float)
    if not len(points):
        return np.zeros(0, dtype=bool)
    bb_mask = np.all((points >= obs_mesh.bounds[0]) & (points <= obs_mesh.bounds[1]), axis=1)
    cand = np.nonzero(bb_mask)[0]
    out = np.zeros(len(points), dtype=bool)
    if not len(cand):
        return out
    cpts = points[cand]
    tri = obs_mesh.triangles
    tmin = tri[:, :, :2].min(axis=1)
    tmax = tri[:, :, :2].max(axis=1)
    tmaxz = tri[:, :, 2].max(axis=1)
    cmin = cpts[:, :2].min(axis=0)
    cmax = cpts[:, :2].max(axis=0)
    czmin = cpts[:, 2].min()
    tmask = (
        (tmax[:, 0] >= cmin[0]) & (tmin[:, 0] <= cmax[0])
        & (tmax[:, 1] >= cmin[1]) & (tmin[:, 1] <= cmax[1])
        & (tmaxz >= czmin)
    )
    sub = tri[tmask]
    if not len(sub):
        return out
    smin = tmin[tmask]
    smax = tmax[tmask]
    v0 = sub[:, 0]
    e1 = sub[:, 1] - v0
    e2 = sub[:, 2] - v0
    det = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]
    good = np.abs(det) > 1e-12
    smin, smax, v0, e1, e2, det = smin[good], smax[good], v0[good], e1[good], e2[good], det[good]
    hits = np.zeros(len(cpts), dtype=int)
    eps_x, eps_y = 1.23e-6, -2.34e-6
    for i in range(len(cpts)):
        px = cpts[i, 0] + eps_x
        py = cpts[i, 1] + eps_y
        pz = cpts[i, 2]
        mask = (px >= smin[:, 0]) & (px <= smax[:, 0]) & (py >= smin[:, 1]) & (py <= smax[:, 1])
        if not mask.any():
            continue
        dx = px - v0[mask, 0]
        dy = py - v0[mask, 1]
        inv_d = 1.0 / det[mask]
        u = (dx * e2[mask, 1] - dy * e2[mask, 0]) * inv_d
        v = (e1[mask, 0] * dy - e1[mask, 1] * dx) * inv_d
        ok = (u >= 0.0) & (v >= 0.0) & (u + v <= 1.0)
        if ok.any():
            hits[i] = int((v0[mask, 2][ok] + u[ok] * e1[mask, 2][ok] + v[ok] * e2[mask, 2][ok] > pz).sum())
    out[cand] = (hits % 2) == 1
    return out
