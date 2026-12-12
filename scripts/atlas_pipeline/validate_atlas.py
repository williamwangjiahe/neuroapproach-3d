"""Validate the manifest and the exported GLB geometry. Exit 1 on failure."""

import json
from pathlib import Path
import sys

import numpy as np
from scipy.spatial import ConvexHull
import trimesh

from atlas_spec import (
    ATLAS, BODY_PARTS_FACES, BODY_PARTS_LICENSE, BODY_PARTS_SOURCE, BODY_PARTS_TO_RAS,
    BRAIN_MAX, BRAIN_MIN, COORDINATES, FSAVERAGE_LICENSE, FSAVERAGE_SOURCE,
    MAX_BYTES, OUTER_MAX, OUTER_MIN, RAS_TO_THREE, STYLES,
)
from geometry import fast_contains, load_ras_meshes
from surface_queries import closest_point, radial_hits, section_membership

# IEEE float32 tolerances when converting GLB positions back to millimeters.
ROUND_TRIP_MM = 0.0001


def _check_geometry(path, entry):
    key = entry["id"]
    meshes = load_ras_meshes(path)
    if not meshes:
        raise ValueError("GLB contains no mesh")
    for node, mesh in meshes.items():
        if not len(mesh.vertices) or not len(mesh.faces) or not np.isfinite(mesh.vertices).all():
            raise ValueError(f"{node}: empty mesh or non-finite coordinates")
        if not mesh.is_volume:
            raise ValueError(f"{node}: mesh is open, inverted, or has inconsistent winding")

    merged = trimesh.util.concatenate(list(meshes.values()))
    if (len(merged.vertices), len(merged.faces)) != (entry.get("vertices"), entry.get("faces")):
        raise ValueError("measured vertex/face counts differ from manifest")
    metadata_bounds = np.array([entry["boundsRas"]["min"], entry["boundsRas"]["max"]])
    metadata_centroid = np.asarray(entry["centroidRas"])
    if (metadata_bounds.shape != (2, 3) or metadata_centroid.shape != (3,)
            or not np.allclose(merged.bounds, metadata_bounds, rtol=0, atol=ROUND_TRIP_MM)
            or not np.allclose(merged.centroid, metadata_centroid, rtol=0, atol=ROUND_TRIP_MM)):
        raise ValueError("inverse-transformed GLB bounds or centroid differ from RAS metadata")
    if np.any(merged.bounds[0] < np.asarray(OUTER_MIN) - ROUND_TRIP_MM) or np.any(
        merged.bounds[1] > np.asarray(OUTER_MAX) + ROUND_TRIP_MM
    ):
        raise ValueError("outside the atlas head and neck envelope")
    if key in BODY_PARTS_FACES:
        if entry["source"] != BODY_PARTS_SOURCE or entry["license"] != BODY_PARTS_LICENSE:
            raise ValueError("incorrect BodyParts3D provenance")
        low, high = BODY_PARTS_FACES[key]
        if not low <= len(merged.faces) <= high:
            raise ValueError(f"mesh requires {low:,}–{high:,} faces")
    if entry["layer"] == "cortex":
        if entry["source"] != FSAVERAGE_SOURCE or entry["license"] != FSAVERAGE_LICENSE or len(merged.faces) < 5000:
            raise ValueError("cortex requires fsaverage5 MNI152 provenance and at least 5,000 faces")
        if np.any(merged.bounds[0] < BRAIN_MIN) or np.any(merged.bounds[1] > BRAIN_MAX):
            raise ValueError("cortex is outside the specified brain envelope")
        if (key.endswith("_left") and merged.bounds[1, 0] >= 0
                or key.endswith("_right") and merged.bounds[0, 0] <= 0):
            raise ValueError("cortical mesh crosses or is on the wrong side of the RAS midline")
    return merged, meshes


def _check_registration(geometry, registration):
    skull = trimesh.util.concatenate([geometry[key][0] for key in ("skull_vault", "skull_base")])
    cortex = np.vstack([geometry[key][0].vertices for key in ("cortex_left", "cortex_right")])
    if np.any(cortex < skull.bounds[0] - ROUND_TRIP_MM) or np.any(cortex > skull.bounds[1] + ROUND_TRIP_MM):
        raise ValueError("a cortex vertex is outside the combined skull bounds")
    # A convex envelope bridges open sutures, followed by a direct check of
    # actual inner and outer triangles wherever the ray intersects bone.
    hull = ConvexHull(skull.vertices)
    for planes in np.array_split(hull.equations, 16):
        if np.any(cortex @ planes[:, :3].T + planes[:, 3] > ROUND_TRIP_MM):
            raise ValueError("a cortex vertex is outside the skull convex envelope")
    center = np.array([0., -12., 0.])
    rays = cortex - center
    radii = np.linalg.norm(rays, axis=1)
    first, last = radial_hits(skull, center, rays / radii[:, None])
    covered = last > 0
    outside = covered & (radii > last + ROUND_TRIP_MM)
    if outside.any():
        raise ValueError(f"{outside.sum()} cortex vertices protrude through the outer skull surface")
    margin = first[covered] - radii[covered]
    if np.any(margin < -ROUND_TRIP_MM):
        raise ValueError(f"{(margin < -ROUND_TRIP_MM).sum()} cortex rays pass the inner skull surface "
                         f"({margin.min():.3f} mm worst case)")
    exposed = cortex[ConvexHull(cortex).vertices]
    _, clearance, _ = closest_point(skull, exposed)
    p10, p50, p90 = np.percentile(clearance, [10, 50, 90])
    print(f"PASS cortex enclosure: {len(cortex):,} vertices, {covered.sum():,} with direct bone hits, "
          f"{(~covered).sum()} checked against the sutural envelope; minimum inner ray gap {margin.min():.2f} mm.")
    print(f"Cortical convexity distance to bone, P10/median/P90: {p10:.2f}/{p50:.2f}/{p90:.2f} mm.")

    skin = geometry["skin_head_neck"][0]
    skin_parts = geometry["skin_head_neck"][1]
    if (
        len(skin_parts["Outer head and neck"].split(only_watertight=True, repair=False)) != 1
        or len(skin_parts["Bilateral auricles"].split(only_watertight=True, repair=False)) != 2
    ):
        raise ValueError("skin requires a closed exterior shell and two closed bilateral auricles")
    if abs(skin.bounds[0, 2] - registration["neckCutZ"]) > .01:
        raise ValueError("skin neck cut differs from registration metadata")
    cervical = geometry["cervical_spine"][0]
    if not 11.3 <= cervical.bounds[0, 2] - skin.bounds[0, 2] <= 12.7:
        raise ValueError("neck cut is inconsistent with the cervical spine")
    cord = geometry["brainstem"][1]["Medulla"]
    heights = np.array([-82., -93., -105., -122., -129., -146., -163., -170.])
    samples = []
    for height in heights:
        intersections = trimesh.intersections.mesh_plane(cord, [0, 0, 1], [0, 0, height])
        if not len(intersections):
            raise ValueError(f"medulla/cord does not reach Z={height:g} mm")
        samples.extend(intersections.mean(axis=1))
    lower_bone = trimesh.util.concatenate([skull, cervical])
    if section_membership(lower_bone, np.array(samples)).any():
        raise ValueError("medulla/cord intersects bone at a checked foramen or canal section")
    print("PASS medulla/cord transition through occipital opening and C1–C4 sections.")

    posterior = geometry["arteries_posterior"][1]
    for side in ("Left", "Right"):
        artery = posterior[f"{side} Vertebral V3 to V4"]
        samples = []
        for height in np.arange(-126.9, -70., .5):
            section = trimesh.intersections.mesh_plane(artery, [0, 0, 1], [0, 0, height])
            if not len(section):
                raise ValueError(f"{side} vertebral artery is missing a C1–C2 section")
            samples.extend(section[:, 0])
        if section_membership(lower_bone, np.asarray(samples)).any():
            raise ValueError(f"{side} vertebral artery intersects bone in the sampled C1–C2 route")
    print("PASS bilateral vertebral artery paths through sampled C1–C2 sections.")

    brainstem = geometry["brainstem"][0]
    cerebellum = geometry["cerebellum"][0]
    brainstem_attached_groups = {"cn3_4_6_ocular", "cn5_trigeminal", "cn7_8_cpa", "cn9_12_lower"}
    check_groups = [
        ("arteries_posterior", geometry["arteries_posterior"][1].items()),
        ("cn3_4_6_ocular", geometry["cn3_4_6_ocular"][1].items()),
        ("cn5_trigeminal", geometry["cn5_trigeminal"][1].items()),
        ("cn7_8_cpa", geometry["cn7_8_cpa"][1].items()),
        ("cn9_12_lower", geometry["cn9_12_lower"][1].items()),
        ("veins_dural_sinuses", [
            (name, geometry["veins_dural_sinuses"][1][name])
            for name in ("Left Dandy vein", "Right Dandy vein")
        ]),
    ]
    obstacles = (("brainstem", brainstem), ("cerebellum", cerebellum), ("skull_base+cervical_spine", lower_bone))
    for obs_name, obs_mesh in obstacles:
        obs_min, obs_max = obs_mesh.bounds
        batches = []
        slices = []
        offset = 0
        for group_id, items in check_groups:
            for part_name, part_mesh in items:
                is_cn_branch = group_id in brainstem_attached_groups and any(
                    branch in part_name for branch in ("CN V1", "CN V2", "CN V3")
                )
                is_root_attached = (
                    obs_name == "brainstem"
                    and group_id in brainstem_attached_groups
                    and not is_cn_branch
                )
                verts = part_mesh.vertices
                if is_root_attached:
                    start_pt = verts[-2]
                    if not obs_mesh.contains(np.asarray([start_pt])).any():
                        raise ValueError(f"{group_id}/{part_name} root origin is detached from brainstem")
                    _, root_depth, _ = closest_point(obs_mesh, np.asarray([start_pt]))
                    if root_depth[0] > 1.8:
                        raise ValueError(f"{group_id}/{part_name} root origin sits {root_depth[0]:.2f} mm deep in brainstem (> 1.8 mm)")
                    cisternal_mask = np.linalg.norm(verts - start_pt, axis=1) > 3.5
                    verts = verts[cisternal_mask]
                    if not len(verts):
                        continue
                if np.any(verts.max(axis=0) < obs_min) or np.any(verts.min(axis=0) > obs_max):
                    continue
                mask = np.all((verts >= obs_min) & (verts <= obs_max), axis=1)
                if not mask.any():
                    continue
                filtered = verts[mask]
                batches.append(filtered)
                end = offset + len(filtered)
                slices.append((group_id, part_name, len(part_mesh.vertices), offset, end))
                offset = end
        if not batches:
            continue
        stacked = np.vstack(batches)
        inside_all = np.concatenate([
            obs_mesh.contains(stacked[i:i + 256]) for i in range(0, len(stacked), 256)
        ])
        for group_id, part_name, total_verts, start, end in slices:
            hits = int(inside_all[start:end].sum())
            if hits:
                raise ValueError(
                    f"{group_id}/{part_name} penetrates {obs_name} ({hits}/{total_verts} vertices inside)"
                )
    print("PASS posterior-fossa neurovascular clearance and brainstem root attachment gates.")
    _check_new_neurovascular(geometry)


def _edges_intersect_triangles(mesh_edges, mesh_tris):
    """Exact segment-triangle intersection test bounded by triangle AABB prefiltering."""
    overlap_min = np.maximum(mesh_edges.bounds[0], mesh_tris.bounds[0]) - 1e-5
    overlap_max = np.minimum(mesh_edges.bounds[1], mesh_tris.bounds[1]) + 1e-5
    if np.any(overlap_min > overlap_max):
        return False
    tri_verts = mesh_tris.triangles
    tri_min = tri_verts.min(axis=1)
    tri_max = tri_verts.max(axis=1)
    tri_mask = np.all((tri_max >= overlap_min) & (tri_min <= overlap_max), axis=1)
    if not tri_mask.any():
        return False
    tri_verts = tri_verts[tri_mask]
    tri_min = tri_min[tri_mask]
    tri_max = tri_max[tri_mask]
    edge_verts = mesh_edges.vertices[mesh_edges.edges_unique]
    p0 = edge_verts[:, 0]
    p1 = edge_verts[:, 1]
    seg_min = np.minimum(p0, p1)
    seg_max = np.maximum(p0, p1)
    seg_mask = np.all((seg_max >= overlap_min) & (seg_min <= overlap_max), axis=1)
    if not seg_mask.any():
        return False
    p0 = p0[seg_mask]
    p1 = p1[seg_mask]
    seg_min = seg_min[seg_mask]
    seg_max = seg_max[seg_mask]
    # Chunk segments so pairwise AABB masks stay compact in memory.
    for i in range(0, len(p0), 128):
        s_min = seg_min[i:i + 128, None, :]
        s_max = seg_max[i:i + 128, None, :]
        overlap = np.all((s_min <= tri_max[None, :, :]) & (s_max >= tri_min[None, :, :]), axis=2)
        seg_idx, tri_idx = np.nonzero(overlap)
        if not len(seg_idx):
            continue
        seg_idx = seg_idx + i
        orig = p0[seg_idx]
        dir_vec = p1[seg_idx] - orig
        v0 = tri_verts[tri_idx, 0]
        e1 = tri_verts[tri_idx, 1] - v0
        e2 = tri_verts[tri_idx, 2] - v0
        h = np.cross(dir_vec, e2)
        a = np.einsum("ij,ij->i", e1, h)
        valid = np.abs(a) > 1e-10
        if not valid.any():
            continue
        f = 1.0 / a[valid]
        s = orig[valid] - v0[valid]
        u = f * np.einsum("ij,ij->i", s, h[valid])
        q = np.cross(s, e1[valid])
        v = f * np.einsum("ij,ij->i", dir_vec[valid], q)
        t = f * np.einsum("ij,ij->i", e2[valid], q)
        hit = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1.0 + 1e-6) & (t >= -1e-6) & (t <= 1.0 + 1e-6)
        if hit.any():
            return True
    return False


def _meshes_intersect(mesh_a, mesh_b):
    if np.any(mesh_a.bounds[1] < mesh_b.bounds[0]) or np.any(mesh_a.bounds[0] > mesh_b.bounds[1]):
        return False
    return _edges_intersect_triangles(mesh_a, mesh_b) or _edges_intersect_triangles(mesh_b, mesh_a)


def _chunked_contains(obs_mesh, points):
    if not len(points):
        return np.zeros(0, dtype=bool)
    return np.concatenate([obs_mesh.contains(points[i:i + 256]) for i in range(0, len(points), 256)])


def _check_new_neurovascular(geometry):
    ica_segments = (
        "ICA C1 cervical", "ICA C2 petrous", "ICA C3 lacerum", "ICA C4 cavernous",
        "ICA C5 clinoid", "ICA C6 ophthalmic", "ICA C7 communicating",
    )
    aca_segments = ("ACA A1", "ACA A2", "ACA A3 pericallosal")
    m4_branches = (
        ("frontal opercular", "frontal cortical"),
        ("rolandic opercular", "rolandic cortical"),
        ("temporal opercular", "temporal cortical"),
        ("parietal opercular", "parietal cortical"),
    )
    new_nodes = [
        ("cn1_olfactory", "Left Olfactory bulb"),
        ("cn1_olfactory", "Right Olfactory bulb"),
        ("cn1_olfactory", "Left Olfactory tract"),
        ("cn1_olfactory", "Right Olfactory tract"),
        ("arteries_willis_anterior", "Left Proximal intracranial ophthalmic artery"),
        ("arteries_willis_anterior", "Right Proximal intracranial ophthalmic artery"),
        ("arteries_willis_anterior", "Left Anterior choroidal artery"),
        ("arteries_willis_anterior", "Right Anterior choroidal artery"),
        ("arteries_willis_anterior", "Left Recurrent artery of Heubner"),
        ("arteries_willis_anterior", "Right Recurrent artery of Heubner"),
        ("arteries_mca_left", "Left Medial lenticulostriate artery"),
        ("arteries_mca_right", "Right Medial lenticulostriate artery"),
        ("arteries_mca_left", "Left Lateral lenticulostriate artery"),
        ("arteries_mca_right", "Right Lateral lenticulostriate artery"),
        ("arteries_posterior", "Left Paramedian pontine artery, cisternal segment"),
        ("arteries_posterior", "Right Paramedian pontine artery, cisternal segment"),
        ("veins_dural_sinuses", "Left Parietal parasagittal bridging vein"),
        ("veins_dural_sinuses", "Right Parietal parasagittal bridging vein"),
    ]
    for side in ("Left", "Right"):
        for seg in (*ica_segments, *aca_segments):
            new_nodes.append(("arteries_willis_anterior", f"{side} {seg}"))
        gid_mca = f"arteries_mca_{side.lower()}"
        for _, m4 in m4_branches:
            new_nodes.append((gid_mca, f"{side} MCA M4 {m4}"))

    allowed_junctions = {
        frozenset(("Left Olfactory bulb", "Left Olfactory tract")),
        frozenset(("Right Olfactory bulb", "Right Olfactory tract")),
        frozenset(("Left Paramedian pontine artery, cisternal segment", "Basilar artery")),
        frozenset(("Right Paramedian pontine artery, cisternal segment", "Basilar artery")),
        frozenset(("Left Parietal parasagittal bridging vein", "Superior sagittal sinus")),
        frozenset(("Right Parietal parasagittal bridging vein", "Superior sagittal sinus")),
        frozenset(("Left ACA A1", "AComA")),
        frozenset(("Right ACA A1", "AComA")),
        frozenset(("Left ACA A2", "AComA")),
        frozenset(("Right ACA A2", "AComA")),
    }
    for side in ("Left", "Right"):
        for a, b in zip(ica_segments[:-1], ica_segments[1:]):
            allowed_junctions.add(frozenset((f"{side} {a}", f"{side} {b}")))
        for a, b in zip(aca_segments[:-1], aca_segments[1:]):
            allowed_junctions.add(frozenset((f"{side} {a}", f"{side} {b}")))
        allowed_junctions.update({
            frozenset((f"{side} ICA C4 cavernous", f"{side} Cavernous sinus")),
            frozenset((f"{side} ICA C5 clinoid", f"{side} Cavernous sinus")),
            frozenset((f"{side} Proximal intracranial ophthalmic artery", f"{side} ICA C6 ophthalmic")),
            frozenset((f"{side} ICA C6 ophthalmic", f"{side} PComA")),
            frozenset((f"{side} ICA C7 communicating", f"{side} PComA")),
            frozenset((f"{side} ICA C7 communicating", f"{side} Anterior choroidal artery")),
            frozenset((f"{side} ICA C7 communicating", f"{side} ACA A1")),
            frozenset((f"{side} ICA C7 communicating", f"{side} MCA M1")),
            frozenset((f"{side} ACA A1", f"{side} MCA M1")),
            frozenset((f"{side} ACA A2", f"{side} Recurrent artery of Heubner")),
            frozenset((f"{side} MCA M1", f"{side} Medial lenticulostriate artery")),
            frozenset((f"{side} MCA M1", f"{side} Lateral lenticulostriate artery")),
        })
        for m3, m4 in m4_branches:
            allowed_junctions.add(frozenset((f"{side} MCA M3 {m3}", f"{side} MCA M4 {m4}")))

    solid_obstacles = [
        ("brainstem", geometry["brainstem"][0]),
        ("cerebellum", geometry["cerebellum"][0]),
        ("skull_base", geometry["skull_base"][0]),
        ("skull_vault", geometry["skull_vault"][0]),
        ("cervical_spine", geometry["cervical_spine"][0]),
        ("dura_falx_tentorium", geometry["dura_falx_tentorium"][0]),
        ("cortex_left", geometry["cortex_left"][0]),
        ("cortex_right", geometry["cortex_right"][0]),
    ]
    # Petrous ICA (C2) traverses the intraosseous temporal carotid canal in skull_vault;
    # supraclinoid/interhemispheric medial trunks and proximal Heubner traverse fsaverage5's closed medial-wall cap.
    cortex_cisternal_cap_exempt = {
        "ICA C6 ophthalmic", "ICA C7 communicating", "Anterior choroidal artery",
        "ACA A1", "ACA A2", "ACA A3 pericallosal", "Recurrent artery of Heubner",
    }
    # Deep M1 perforators (medial/lateral lenticulostriate arteries) ascend through the anterior perforated substance
    # inside the hemisphere interior (surrounded by the closed fsaverage5 volume), while remaining surface-intersection free.
    cortex_deep_perforator_exempt = {
        "Medial lenticulostriate artery", "Lateral lenticulostriate artery",
    }
    for group_id, node_name in new_nodes:
        mesh = geometry[group_id][1].get(node_name)
        if mesh is None:
            raise ValueError(f"missing expected neurovascular node {group_id}/{node_name}")
        is_deep_perf = any(item in node_name for item in cortex_deep_perforator_exempt)
        for obs_name, obs_mesh in solid_obstacles:
            if "ICA C2 petrous" in node_name and obs_name == "skull_vault":
                continue
            if obs_name.startswith("cortex_") and any(item in node_name for item in cortex_cisternal_cap_exempt):
                continue
            if obs_name.startswith("cortex_") and is_deep_perf:
                if _meshes_intersect(mesh, obs_mesh):
                    raise ValueError(f"{group_id}/{node_name} intersects surface of {obs_name}")
                continue
            if np.any(mesh.bounds[1] < obs_mesh.bounds[0]) or np.any(mesh.bounds[0] > obs_mesh.bounds[1]):
                continue
            mask = np.all((mesh.vertices >= obs_mesh.bounds[0]) & (mesh.vertices <= obs_mesh.bounds[1]), axis=1)
            if mask.any() and _chunked_contains(obs_mesh, mesh.vertices[mask]).any():
                raise ValueError(f"{group_id}/{node_name} penetrates {obs_name}")
            if _meshes_intersect(mesh, obs_mesh):
                raise ValueError(f"{group_id}/{node_name} intersects surface of {obs_name}")

    neurovascular_ids = (
        "arteries_willis_anterior", "arteries_mca_left", "arteries_mca_right", "arteries_posterior",
        "veins_dural_sinuses", "veins_deep_galen", "cn1_olfactory", "cn2_optic",
        "cn3_4_6_ocular", "cn5_trigeminal", "cn7_8_cpa", "cn9_12_lower",
    )
    all_nv = [
        (gid, pname, pmesh)
        for gid in neurovascular_ids
        for pname, pmesh in geometry[gid][1].items()
    ]
    for group_id, node_name in new_nodes:
        mesh = geometry[group_id][1][node_name]
        for other_gid, other_name, other_mesh in all_nv:
            if (group_id, node_name) == (other_gid, other_name):
                continue
            if frozenset((node_name, other_name)) in allowed_junctions:
                continue
            if _meshes_intersect(mesh, other_mesh):
                raise ValueError(f"{group_id}/{node_name} unexpectedly intersects {other_gid}/{other_name}")

    brainstem = geometry["brainstem"][0]
    skull_base = geometry["skull_base"][0]
    sss = geometry["veins_dural_sinuses"][1]["Superior sagittal sinus"]
    basilar = geometry["arteries_posterior"][1]["Basilar artery"]
    optic_chiasm = geometry["cn2_optic"][1]["Optic chiasm"]
    for side in ("Left", "Right"):
        pontine = geometry["arteries_posterior"][1][f"{side} Paramedian pontine artery, cisternal segment"]
        if not _chunked_contains(basilar, np.asarray([pontine.vertices[-2]])).any():
            raise ValueError(f"{side} paramedian pontine origin must sit inside Basilar artery")
        _, p_dist, _ = closest_point(brainstem, pontine.vertices)
        if not 0.15 <= p_dist.min() <= 0.70:
            raise ValueError(f"{side} paramedian pontine brainstem gap {p_dist.min():.3f} mm outside 0.15–0.70 mm")

        bulb = geometry["cn1_olfactory"][1][f"{side} Olfactory bulb"]
        _, b_dist, _ = closest_point(skull_base, bulb.vertices)
        if not 0.20 <= b_dist.min() <= 1.20:
            raise ValueError(f"{side} olfactory bulb skull-base gap {b_dist.min():.3f} mm outside 0.20–1.20 mm")

        vein = geometry["veins_dural_sinuses"][1][f"{side} Parietal parasagittal bridging vein"]
        if not _chunked_contains(sss, np.asarray([vein.vertices[-1]])).any():
            raise ValueError(f"{side} parasagittal bridging vein must drain into Superior sagittal sinus")
        ipsi_cortex = geometry[f"cortex_{side.lower()}"][0]
        _, v_dist, _ = closest_point(ipsi_cortex, np.asarray([vein.vertices[-2]]))
        if v_dist[0] > 1.0:
            raise ValueError(f"{side} parasagittal bridging vein cortical origin gap {v_dist[0]:.3f} mm > 1.0 mm")

        oph = geometry["arteries_willis_anterior"][1][f"{side} Proximal intracranial ophthalmic artery"]
        ica_c6 = geometry["arteries_willis_anterior"][1][f"{side} ICA C6 ophthalmic"]
        if not _chunked_contains(ica_c6, np.asarray([oph.vertices[-2]])).any():
            raise ValueError(f"{side} ophthalmic origin must sit inside ipsilateral ICA C6 ophthalmic")
        optic = geometry["cn2_optic"][1][f"{side} CN II optic nerve"]
        _, o_dist, _ = closest_point(optic, np.asarray([oph.vertices[-1]]))
        if not 1.0 <= o_dist[0] <= 3.0:
            raise ValueError(f"{side} ophthalmic tip-to-optic gap {o_dist[0]:.3f} mm outside 1.0–3.0 mm")

        acha = geometry["arteries_willis_anterior"][1][f"{side} Anterior choroidal artery"]
        ica_c7 = geometry["arteries_willis_anterior"][1][f"{side} ICA C7 communicating"]
        if not _chunked_contains(ica_c7, np.asarray([acha.vertices[-2]])).any():
            raise ValueError(f"{side} anterior choroidal artery origin must sit inside ipsilateral ICA C7 communicating")
        acha_cisternal = acha.vertices[acha.vertices[:, 1] <= -2.0]
        if len(acha_cisternal) and _chunked_contains(ipsi_cortex, acha_cisternal).any():
            raise ValueError(f"{side} distal cisternal AChA penetrates {side} cortex")

        # Verify zero AICA/ICA conflict, AICA vs CN VII/VIII separation, CN III vs SCA/V1, CN IX vs sigmoid, and Optic/PComA crossing.
        aica = geometry["arteries_posterior"][1][f"{side} AICA"]
        for seg in ica_segments:
            ica_seg = geometry["arteries_willis_anterior"][1][f"{side} {seg}"]
            _, a_dist, _ = closest_point(ica_seg, aica.vertices)
            if a_dist.min() < 3.0:
                raise ValueError(f"{side} AICA clearance to {seg} is {a_dist.min():.2f} mm (< 3.0 mm)")

        cn7 = geometry["cn7_8_cpa"][1][f"{side} CN VII facial"]
        cn8 = geometry["cn7_8_cpa"][1][f"{side} CN VIII vestibulocochlear"]
        if _meshes_intersect(aica, cn7) or _chunked_contains(cn7, aica.vertices).any():
            raise ValueError(f"{side} baseline AICA penetrates/intersects {side} CN VII facial")
        if _meshes_intersect(aica, cn8) or _chunked_contains(cn8, aica.vertices).any():
            raise ValueError(f"{side} baseline AICA penetrates/intersects {side} CN VIII vestibulocochlear")

        cn3 = geometry["cn3_4_6_ocular"][1][f"{side} CN III oculomotor"]
        sca = geometry["arteries_posterior"][1][f"{side} SCA"]
        cn5_v1 = geometry["cn5_trigeminal"][1][f"{side} CN V1 ophthalmic"]
        if _meshes_intersect(cn3, sca) or _chunked_contains(sca, cn3.vertices).any():
            raise ValueError(f"{side} CN III oculomotor penetrates/intersects {side} SCA")
        if _meshes_intersect(cn3, cn5_v1) or _chunked_contains(cn5_v1, cn3.vertices).any():
            raise ValueError(f"{side} CN III oculomotor penetrates/intersects {side} CN V1 ophthalmic")

        cn9 = geometry["cn9_12_lower"][1][f"{side} CN IX glossopharyngeal"]
        sigmoid = geometry["veins_dural_sinuses"][1][f"{side} Sigmoid sinus"]
        if _meshes_intersect(cn9, sigmoid) or _chunked_contains(sigmoid, cn9.vertices).any():
            raise ValueError(f"{side} CN IX glossopharyngeal penetrates/intersects {side} Sigmoid sinus")

        pcom = geometry["arteries_willis_anterior"][1][f"{side} PComA"]
        optic_tract = geometry["cn2_optic"][1][f"{side} Optic tract"]
        for optic_name, optic_mesh in (("CN II optic nerve", optic), ("Optic tract", optic_tract), ("Optic chiasm", optic_chiasm)):
            if _meshes_intersect(pcom, optic_mesh):
                raise ValueError(f"{side} PComA intersects {optic_name}")
            _, p_opt_dist, _ = closest_point(optic_mesh, pcom.vertices)
            if p_opt_dist.min() < 1.0:
                raise ValueError(f"{side} PComA clearance to {optic_name} is {p_opt_dist.min():.2f} mm (< 1.0 mm)")

        for _, m4 in m4_branches:
            m4_mesh = geometry[f"arteries_mca_{side.lower()}"][1][f"{side} MCA M4 {m4}"]
            _, m4_dist, _ = closest_point(ipsi_cortex, m4_mesh.vertices)
            if m4_dist.min() > 2.8:
                raise ValueError(f"{side} MCA M4 {m4} pial proximity {m4_dist.min():.2f} mm (> 2.8 mm)")

    left_tract = geometry["cn1_olfactory"][1]["Left Olfactory tract"]
    left_oph = geometry["arteries_willis_anterior"][1]["Left Proximal intracranial ophthalmic artery"]
    _, to_dist, _ = closest_point(left_oph, left_tract.vertices)
    if to_dist.min() < 0.30:
        raise ValueError(f"Left olfactory tract to ophthalmic artery clearance {to_dist.min():.3f} mm < 0.30 mm")

    galen = geometry["veins_deep_galen"][1]["Vein of Galen"]
    straight_sinus = geometry["veins_dural_sinuses"][1]["Straight sinus"]
    galen_origin = galen.vertices[-2]
    straight_origin = straight_sinus.vertices[-2]
    if float(np.linalg.norm(galen_origin - straight_origin)) < 4.0:
        raise ValueError("Vein of Galen origin must sit upstream of Straight sinus origin (>= 4.0 mm)")

    dura_parts = geometry["dura_falx_tentorium"][1]
    expected_dura_nodes = (
        "Falx cerebri",
        "Tentorium cerebelli",
        "Falx cerebelli",
        "Diaphragma sellae",
        "Clival dura",
        "Left cavernous sinus dural wall",
        "Right cavernous sinus dural wall",
        "Left Meckel cave dura",
        "Right Meckel cave dura",
    )
    missing_dura = [name for name in expected_dura_nodes if name not in dura_parts]
    if missing_dura:
        raise ValueError(f"dura_falx_tentorium missing expected nodes: {', '.join(missing_dura)}")
    dura_obstacles = (
        ("cortex_left", geometry["cortex_left"][0]),
        ("cortex_right", geometry["cortex_right"][0]),
        ("cerebellum", geometry["cerebellum"][0]),
        ("brainstem", brainstem),
        ("hippocampus_left", geometry["hippocampus_left"][0]),
        ("hippocampus_right", geometry["hippocampus_right"][0]),
        ("ventricles", geometry["ventricles"][0]),
        ("corpus_callosum", geometry["corpus_callosum"][0]),
        ("pituitary_sella", geometry["pituitary_sella"][0]),
        ("pineal", geometry["pineal"][0]),
        ("basal_ganglia_left", geometry["basal_ganglia_left"][0]),
        ("basal_ganglia_right", geometry["basal_ganglia_right"][0]),
        ("thalamus_left", geometry["thalamus_left"][0]),
        ("thalamus_right", geometry["thalamus_right"][0]),
        ("skull_vault", geometry["skull_vault"][0]),
        ("skull_base", skull_base),
    )
    for dura_name, dura_mesh in dura_parts.items():
        for obs_name, obs_mesh in dura_obstacles:
            if np.any(dura_mesh.bounds[1] < obs_mesh.bounds[0]) or np.any(dura_mesh.bounds[0] > obs_mesh.bounds[1]):
                continue
            inside = fast_contains(obs_mesh, dura_mesh.vertices)
            if inside.any():
                raise ValueError(
                    f"dura_falx_tentorium/{dura_name} penetrates {obs_name} ({int(inside.sum())} vertices)"
                )

    dura_nv_guards = [
        *[
            (f"arteries_posterior/{side} {branch}", geometry["arteries_posterior"][1][f"{side} {branch}"])
            for side in ("Left", "Right")
            for branch in ("PCA P2", "SCA")
        ],
        *[
            (f"arteries_willis_anterior/{side} Anterior choroidal artery",
             geometry["arteries_willis_anterior"][1][f"{side} Anterior choroidal artery"])
            for side in ("Left", "Right")
        ],
        *[
            (f"cn3_4_6_ocular/{pname}", pmesh)
            for pname, pmesh in geometry["cn3_4_6_ocular"][1].items()
        ],
        *[
            (f"cn5_trigeminal/{pname}", pmesh)
            for pname, pmesh in geometry["cn5_trigeminal"][1].items()
        ],
        ("veins_dural_sinuses/Left Dandy vein", geometry["veins_dural_sinuses"][1]["Left Dandy vein"]),
        ("veins_dural_sinuses/Right Dandy vein", geometry["veins_dural_sinuses"][1]["Right Dandy vein"]),
    ]
    for dura_name, dura_mesh in dura_parts.items():
        for nv_label, nv_mesh in dura_nv_guards:
            if _meshes_intersect(dura_mesh, nv_mesh):
                raise ValueError(f"dura_falx_tentorium/{dura_name} unexpectedly intersects {nv_label}")

    from scipy.spatial import cKDTree

    def _min_surface_gap(mesh_a, mesh_b, candidate_k=200):
        dists, _ = cKDTree(mesh_b.vertices).query(mesh_a.vertices, k=1)
        idx = np.argsort(dists)[:min(candidate_k, len(dists))]
        _, exact_dists, _ = closest_point(mesh_b, mesh_a.vertices[idx])
        return float(exact_dists.min())

    tentorium = dura_parts["Tentorium cerebelli"]
    for ref_key in ("cerebellum", "cortex_left", "cortex_right"):
        min_gap = _min_surface_gap(tentorium, geometry[ref_key][0])
        if min_gap > 1.5:
            raise ValueError(f"Tentorium cerebelli gap to {ref_key} is {min_gap:.2f} mm (> 1.5 mm)")

    for side in ("Left", "Right"):
        sps = geometry["veins_dural_sinuses"][1][f"{side} Superior petrosal sinus"]
        _, sps_dists, _ = closest_point(tentorium, sps.vertices)
        med_sps = float(np.median(sps_dists))
        if med_sps > 3.5:
            raise ValueError(f"{side} Superior petrosal sinus median distance to Tentorium is {med_sps:.2f} mm (> 3.5 mm)")

        cn5_root = geometry["cn5_trigeminal"][1][f"{side} CN V root and Meckel cave"]
        if _meshes_intersect(sps, cn5_root):
            raise ValueError(f"{side} Superior petrosal sinus intersects {side} CN V root and Meckel cave")
        mc_dura = dura_parts[f"{side} Meckel cave dura"]
        _, mc_dists, _ = closest_point(cn5_root, mc_dura.vertices)
        mc_min = float(mc_dists.min())
        mc_med = float(np.median(mc_dists))
        if mc_min < 0.15 or mc_med > 2.0:
            raise ValueError(
                f"{side} Meckel cave dura to CN V root distances out of bounds "
                f"(min={mc_min:.2f} mm, median={mc_med:.2f} mm)"
            )

    parenchyma_guards = (
        ("cortex_left", geometry["cortex_left"][0]),
        ("cortex_right", geometry["cortex_right"][0]),
        ("hippocampus_left", geometry["hippocampus_left"][0]),
        ("hippocampus_right", geometry["hippocampus_right"][0]),
    )
    for part_name, part_mesh in geometry["cn5_trigeminal"][1].items():
        for obs_name, obs_mesh in parenchyma_guards:
            if np.any(part_mesh.bounds[1] < obs_mesh.bounds[0]) or np.any(part_mesh.bounds[0] > obs_mesh.bounds[1]):
                continue
            inside = fast_contains(obs_mesh, part_mesh.vertices)
            if inside.any():
                raise ValueError(f"cn5_trigeminal/{part_name} penetrates {obs_name} ({int(inside.sum())} vertices)")

    falx_cerebelli = dura_parts["Falx cerebelli"]
    fc_gap = _min_surface_gap(falx_cerebelli, geometry["cerebellum"][0])
    if fc_gap > 3.0:
        raise ValueError(f"Falx cerebelli gap to cerebellum is {fc_gap:.2f} mm (> 3.0 mm)")

    diaphragma = dura_parts["Diaphragma sellae"]
    diaph_gap = _min_surface_gap(diaphragma, geometry["pituitary_sella"][0])
    if diaph_gap > 1.0:
        raise ValueError(f"Diaphragma sellae gap to pituitary_sella is {diaph_gap:.2f} mm (> 1.0 mm)")

    falx_cerebri = dura_parts["Falx cerebri"]
    vertex_mask = (falx_cerebri.vertices[:, 1] >= -40.0) & (falx_cerebri.vertices[:, 1] <= -20.0)
    if not vertex_mask.any() or float(falx_cerebri.vertices[vertex_mask, 2].max()) < 79.0:
        raise ValueError("Falx cerebri vertex roof in y in [-40, -20] must reach Z >= 79.0 mm")

    print("PASS segmented ICA C1–C7, ACA A1–A3, MCA M3–M4, Heubner, lenticulostriate & clearance gates.")
    _check_chain_continuity(geometry, ica_segments, aca_segments, m4_branches)
    _check_bifurcation_seating(geometry, m4_branches)


def _cap_ring_indices(mesh, cap_vertex_index):
    ring = set()
    for face in mesh.faces:
        if cap_vertex_index in face:
            for vid in face:
                if vid != cap_vertex_index:
                    ring.add(int(vid))
    return sorted(ring)


def _plane_normal(points, center):
    centered = points - center
    _, _, vh = np.linalg.svd(centered, full_matrices=False)
    return vh[-1]


def _check_segment_sequence(part_map, seg_names):
    seg_meshes = [part_map[name] for name in seg_names]
    for idx in range(len(seg_meshes) - 1):
        a_name, b_name = seg_names[idx], seg_names[idx + 1]
        ma, mb = seg_meshes[idx], seg_meshes[idx + 1]
        cap_idx_a = len(ma.vertices) - 1
        cap_idx_b = len(mb.vertices) - 2
        cap_a = ma.vertices[cap_idx_a]
        cap_b = mb.vertices[cap_idx_b]
        center_gap = float(np.linalg.norm(cap_a - cap_b))
        if center_gap > 0.001:
            raise ValueError(f"{a_name}->{b_name} center gap {center_gap:.4f} mm > 0.001 mm")

        idx_ring_a = _cap_ring_indices(ma, cap_idx_a)
        idx_ring_b = _cap_ring_indices(mb, cap_idx_b)
        if len(idx_ring_a) < 12 or len(idx_ring_a) != len(idx_ring_b):
            raise ValueError(f"{a_name}->{b_name} boundary ring counts mismatch ({len(idx_ring_a)} vs {len(idx_ring_b)})")

        ring_a = ma.vertices[idx_ring_a]
        ring_b = mb.vertices[idx_ring_b]
        dists = np.linalg.norm(ring_a[:, None, :] - ring_b[None, :, :], axis=2)
        perm = np.argmin(dists, axis=1)
        if len(set(perm.tolist())) != len(idx_ring_a):
            raise ValueError(f"{a_name}->{b_name} boundary ring vertices fail 1-to-1 bijection")
        max_vert_gap = float(dists[np.arange(len(idx_ring_a)), perm].max())
        if max_vert_gap > 0.002:
            raise ValueError(f"{a_name}->{b_name} ring vertex mismatch {max_vert_gap:.4f} mm > 0.002 mm")

        plane_a = _plane_normal(ring_a, cap_a)
        plane_b = _plane_normal(ring_b, cap_b)
        tangent_jump = float(np.rad2deg(np.arccos(np.clip(abs(np.dot(plane_a, plane_b)), 0.0, 1.0))))
        if tangent_jump > 0.5:
            raise ValueError(f"{a_name}->{b_name} tangent jump {tangent_jump:.2f} deg > 0.5 deg")

        norm_a = ma.vertex_normals[idx_ring_a]
        norm_b = mb.vertex_normals[[idx_ring_b[j] for j in perm]]
        dot = np.clip(np.einsum("ij,ij->i", norm_a, norm_b), -1.0, 1.0)
        norm_jump = float(np.rad2deg(np.arccos(dot)).max())
        if norm_jump > 1.5:
            raise ValueError(f"{a_name}->{b_name} outward normal crease {norm_jump:.2f} deg > 1.5 deg")

    for i in range(len(seg_meshes)):
        for j in range(i + 2, len(seg_meshes)):
            if _meshes_intersect(seg_meshes[i], seg_meshes[j]):
                raise ValueError(f"Non-adjacent {seg_names[i]} intersects {seg_names[j]}")


def _check_chain_continuity(geometry, ica_segments, aca_segments, m4_branches):
    willis_parts = geometry["arteries_willis_anterior"][1]
    junction_count = 0
    for side in ("Left", "Right"):
        _check_segment_sequence(willis_parts, [f"{side} {seg}" for seg in ica_segments])
        junction_count += len(ica_segments) - 1
        _check_segment_sequence(willis_parts, [f"{side} {seg}" for seg in aca_segments])
        junction_count += len(aca_segments) - 1
        mca_parts = geometry[f"arteries_mca_{side.lower()}"][1]
        for m3, m4 in m4_branches:
            _check_segment_sequence(mca_parts, [f"{side} MCA M3 {m3}", f"{side} MCA M4 {m4}"])
            junction_count += 1
    print(f"PASS bilateral ICA/ACA/MCA mesh, tangent, and normal continuity gates ({junction_count} junctions).")


def _check_bifurcation_seating(geometry, m4_branches):
    willis_parts = geometry["arteries_willis_anterior"][1]
    for side in ("Left", "Right"):
        mca_parts = geometry[f"arteries_mca_{side.lower()}"][1]
        pairs = [
            (willis_parts[f"{side} ACA A1"], willis_parts[f"{side} ICA C7 communicating"], f"{side} ACA A1", f"{side} ICA C7"),
            (mca_parts[f"{side} MCA M1"], willis_parts[f"{side} ICA C7 communicating"], f"{side} MCA M1", f"{side} ICA C7"),
            (mca_parts[f"{side} MCA superior M2"], mca_parts[f"{side} MCA M1"], f"{side} MCA superior M2", f"{side} MCA M1"),
            (mca_parts[f"{side} MCA inferior M2"], mca_parts[f"{side} MCA M1"], f"{side} MCA inferior M2", f"{side} MCA M1"),
            (willis_parts[f"{side} Recurrent artery of Heubner"], willis_parts[f"{side} ACA A2"], f"{side} Heubner", f"{side} ACA A2"),
            (mca_parts[f"{side} Medial lenticulostriate artery"], mca_parts[f"{side} MCA M1"], f"{side} Medial LSA", f"{side} MCA M1"),
            (mca_parts[f"{side} Lateral lenticulostriate artery"], mca_parts[f"{side} MCA M1"], f"{side} Lateral LSA", f"{side} MCA M1"),
        ]
        for m3, _ in m4_branches:
            parent_m2 = "MCA superior M2" if m3 in ("frontal opercular", "rolandic opercular") else "MCA inferior M2"
            pairs.append((mca_parts[f"{side} MCA M3 {m3}"], mca_parts[f"{side} {parent_m2}"], f"{side} MCA M3 {m3}", f"{side} {parent_m2}"))
        for child_mesh, parent_mesh, child_name, parent_name in pairs:
            if not _chunked_contains(parent_mesh, np.asarray([child_mesh.vertices[-2]])).any():
                raise ValueError(f"{child_name} origin is not seated inside {parent_name}")
    print("PASS bilateral bifurcation and perforator lumen-seating gates (22 origins).")


def validate(directory: Path) -> bool:
    try:
        with (directory / "manifest.json").open(encoding="utf-8") as stream:
            manifest = json.load(stream)
        entries = manifest["structures"]
        structures = {entry["id"]: entry for entry in entries}
        registration = manifest["bodyParts3dRegistration"]
        if registration["matrix"] != [list(row) for row in BODY_PARTS_TO_RAS]:
            raise ValueError("BodyParts3D affine mismatch")
        if len(entries) != len(structures):
            raise ValueError("duplicate structure IDs")
        if manifest["coordinateSystem"] != COORDINATES or manifest["rasToThree"] != [
            list(row) for row in RAS_TO_THREE
        ]:
            raise ValueError("manifest coordinate convention mismatch")
    except (OSError, KeyError, TypeError, ValueError) as error:
        print(f"FAIL manifest: {error}")
        return False

    files = {path.name: path.stat().st_size for path in directory.glob("*.glb") if path.is_file()}
    size = sum(files.values())
    errors = []
    for key in sorted(structures.keys() - STYLES.keys()):
        errors.append(f"unexpected structure: {key}")
    for extra in sorted(files.keys() - {f"{key}.glb" for key in STYLES}):
        errors.append(f"unexpected GLB: {extra}")

    print(f"{'Structure':<33} {'Vertices':>8} {'Faces':>8} {'Bytes':>9}   Result")
    print("-" * 78)
    geometry = {}
    for key in STYLES:
        entry = structures.get(key, {})
        filename = f"{key}.glb"
        status = "PASS"
        try:
            if not entry:
                raise ValueError("missing manifest entry")
            if entry.get("file") != filename or filename not in files:
                raise ValueError("missing GLB or incorrect filename")
            if (entry.get("layer"), entry.get("defaultColor"), entry.get("defaultOpacity")) != STYLES[key]:
                raise ValueError("layer or material defaults differ from specification")
            if not entry.get("source") or not entry.get("license"):
                raise ValueError("missing source or license")
            geometry[key] = _check_geometry(directory / filename, entry)
        except (OSError, AttributeError, IndexError, KeyError, RuntimeError, TypeError, ValueError) as error:
            errors.append(f"{key}: {error}")
            status = "FAIL"
        print(f"{key:<33} {str(entry.get('vertices', '-')):>8} {str(entry.get('faces', '-')):>8} "
              f"{files.get(filename, 0):>9,}   {status}")

    print("-" * 78)
    print(f"{len(structures)} manifest entries, {len(files)} GLBs, {size:,} bytes ({size / 1_000_000:.3f} MB)")
    if not errors:
        try:
            _check_registration(geometry, registration)
        except (KeyError, TypeError, ValueError, RuntimeError) as error:
            errors.append(f"registration: {error}")
    if files.get("skin_head_neck.glb", 0) >= 800_000:
        errors.append("skin_head_neck.glb must be smaller than 800,000 bytes")
    if size >= MAX_BYTES:
        errors.append(f"GLBs must be smaller than {MAX_BYTES:,} bytes")
    for error in errors:
        print(f"FAIL {error}")
    print("Atlas validation " + ("FAIL" if errors else "PASS"))
    return not errors


if __name__ == "__main__":
    sys.exit(0 if validate(ATLAS) else 1)
