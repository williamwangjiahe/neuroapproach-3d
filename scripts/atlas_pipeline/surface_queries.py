"""Surface queries that can also run with the offline atlas environment."""

import numpy as np
from scipy.spatial import cKDTree
import trimesh


def closest_point(mesh, points):
    try:
        return trimesh.proximity.closest_point(mesh, points)
    except ModuleNotFoundError as error:
        if error.name != "rtree":
            raise
        # Bound memory in the exact, exhaustive Trimesh query when Rtree is absent.
        batches = np.array_split(points, max(1, (len(points) + 7) // 8))
        nearest = [trimesh.proximity.closest_point_naive(mesh, batch) for batch in batches]
        return tuple(np.concatenate(items) for items in zip(*nearest))


def radial_hits(mesh, center, directions):
    """Return the first and last intersections of rays from an intracranial point."""
    triangles = mesh.triangles - center
    midpoint = triangles.mean(axis=1)
    axis = midpoint / np.linalg.norm(midpoint, axis=1)[:, None]
    corners = triangles / np.linalg.norm(triangles, axis=2)[:, :, None]
    angle_bound = np.linalg.norm(corners - axis[:, None, :], axis=2).max(axis=1)
    # Every triangle fits within the angular cone of its furthest vertex.
    bins = np.ceil((angle_bound + 1e-8) / .01).astype(int)
    tree = cKDTree(directions)
    first = np.full(len(directions), np.inf)
    last = np.zeros(len(directions))
    normals = mesh.face_normals
    for radius_bin in np.unique(bins):
        candidates = np.flatnonzero(bins == radius_bin)
        matches = tree.query_ball_point(axis[candidates], radius_bin * .01, workers=-1)
        counts = np.array([len(group) for group in matches])
        if not counts.any():
            continue
        ray = np.concatenate(matches).astype(int)
        face = np.repeat(candidates, counts)
        direction = directions[ray]
        normal = normals[face]
        slope = np.einsum("ij,ij->i", normal, direction)
        cross_plane = np.abs(slope) > 1e-10
        ray, face, direction, normal, slope = (
            array[cross_plane] for array in (ray, face, direction, normal, slope)
        )
        distance = np.einsum("ij,ij->i", normal, triangles[face, 0]) / slope
        forward = distance > 0
        ray, face, direction, distance = (array[forward] for array in (ray, face, direction, distance))
        weights = trimesh.triangles.points_to_barycentric(
            triangles[face], direction * distance[:, None],
        )
        hit = weights.min(axis=1) >= -1e-8
        np.minimum.at(first, ray[hit], distance[hit])
        np.maximum.at(last, ray[hit], distance[hit])
    return first, last


def section_membership(mesh, samples):
    """Point-in-solid at horizontal sections using an even–odd segment count."""
    inside = np.zeros(len(samples), dtype=bool)
    for height in np.unique(samples[:, 2]):
        rows = samples[:, 2] == height
        lines = trimesh.intersections.mesh_plane(mesh, [0, 0, 1], [0, 0, height])
        a, b = lines[:, 0, :2], lines[:, 1, :2]
        x, y = samples[rows, :2].T[:, :, None]
        crossing = (a[:, 1] > y) != (b[:, 1] > y)
        delta_y = b[:, 1] - a[:, 1]
        reach = np.divide(b[:, 0] - a[:, 0], delta_y, out=np.zeros_like(delta_y), where=delta_y != 0)
        crossing &= x < a[:, 0] + (y - a[:, 1]) * reach
        inside[rows] = crossing.sum(axis=1) % 2 != 0
    return inside
