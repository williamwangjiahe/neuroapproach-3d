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
        mesh = scene.geometry[geometry].copy()
        mesh.apply_transform(to_ras @ transform)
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


def field_mesh(field, origin, spacing, level=0):
    vertices, faces, _, _ = marching_cubes(
        field, level, spacing=tuple(spacing), allow_degenerate=False,
    )
    return _mesh(vertices + origin, faces)
