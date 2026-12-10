"""Project authored overlay seeds onto the current, exported RAS surfaces."""

import argparse
from dataclasses import dataclass
import json
import re

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
import shapely
from shapely.geometry import LineString, Polygon
from shapely.ops import substring, unary_union
import trimesh

from atlas_spec import ATLAS, ROOT
from geometry import load_ras_meshes
from surface_queries import closest_point, radial_hits, section_membership

SEEDS = ROOT / "scripts" / "atlas_pipeline" / "overlay_seeds.json"
APPROACHES = ROOT / "src" / "data" / "approaches.ts"
CATALOG = ROOT / "src" / "data" / "anatomyCatalog.ts"
BONE_FIELDS = {"boneFlapRas", "burrHolesRas", "defaultEntryRas"}
DRILLING_FIELDS = {"boneDrillingRas", "boneDrillingLabel"}
MAX_FLAP_VERTICES = 44
FIELD = re.compile(r"(?m)^([ \t]*)(\w+Ras): (\[\s*(?:\[[^\[\]]*\]\s*,?\s*)+\]|\[[^\[\]]*\])")
APPROACH = re.compile(r"(?m)^    id: '([^']+)',")
VARIANT = re.compile(r"(?m)^        id: '([^']+)',")
LANDMARK = re.compile(r"(\{ id: '([^']+)'[^\r\n]*?\bras: )(\[[^\]\r\n]+\])")
HAIRLINE = re.compile(r"(?m)^export const HAIRLINE_CONTOUR_RAS: RasPoint3D\[\] = \[[\s\S]*?^\]")
OVERRIDE = re.compile(r"(?m)^        craniotomyOverride: \{\r?\n[\s\S]*?^        \},\r?\n")
LEFT_OVERRIDE = re.compile(r"(?m)^        leftSideGeometry: \{\r?\n[\s\S]*?^        \},\r?\n")
DRILLING = re.compile(r"(?m)^      boneDrillingRas: \[[\s\S]*?^      \],\r?\n"
                      r"^      boneDrillingLabel: [^\r\n]+\r?\n")
ATLAS_CENTER = np.array([0., -15., -5.])
PROJECTION_RADIUS = 88.
POSTERIOR_HELIX_Y = -36.4
SINUS_CLEARANCE_APPROACHES = {"retrosigmoid", "midline-suboccipital", "far-lateral"}
SINUS_NAMES = ("Right Transverse sinus", "Right Sigmoid sinus", "Torcula")
POSTERIOR_GAP_RANGES = {
    "retrosigmoid-c": (8., 15.),
    "suboccipital-paramedian-u": (11., 14.),
    "far-lateral-horseshoe": (11., 15.),
}
POSTERIOR_CENTERED_INCISIONS = {"retrosigmoid-linear", "retrosigmoid-lazy-s", "far-lateral-retroauricular"}
RQM_VARIANTS = {"trauma-rqm", "trauma-extended-rqm"}
INCISION_SMOOTHING_PASSES = {"trauma-rqm": 10, "trauma-extended-rqm": 7, "far-lateral-hockey": 5}
LEFT_RQM_SMOOTHING_PASSES = {"trauma-rqm": 12, "trauma-extended-rqm": 9}
LEFT_RQM_Y_OFFSETS = {
    "trauma-rqm": {1: 0.70, 2: 1.26, 3: 1.26, 4: 0.35},
    "trauma-extended-rqm": {1: 1.0, 2: 1.8, 3: 1.8, 4: 0.5},
}

# The geometric category is explicit because some named shapes share rules
# (e.g. the retroauricular short arc uses the linear fit). Enclosing routes
# use a straight chord or a skin-projected anatomical pedicle where specified.
VARIANT_CATEGORIES = {
    "pterional-standard": "enclosing",
    "pterional-mini": "enclosing",
    "lso-hernesniemi": "enclosing",
    "lso-short-frontotemporal": "enclosing",
    "mlso-extended-hairline": "enclosing",
    "mlso-eyebrow-lateral": "eyebrow",
    "oz-frontotemporal": "enclosing",
    "oz-hemicoronal": "enclosing",
    "subfrontal-unilateral": "enclosing",
    "subfrontal-eyebrow": "eyebrow",
    "subfrontal-bicoronal": "bicoronal",
    "aih-coronal": "linear",
    "aih-horseshoe": "enclosing",
    "insular-frontotemporal": "enclosing",
    "insular-posterior-qmark": "enclosing",
    "convexity-curved": "enclosing",
    "convexity-linear": "linear",
    "subtemporal-horseshoe": "enclosing",
    "subtemporal-linear": "linear",
    "subtemporal-qmark": "enclosing",
    "mod-subtemporal-ext-qmark": "enclosing",
    "mod-subtemporal-arch": "enclosing",
    "kawase-qmark": "enclosing",
    "kawase-horseshoe": "enclosing",
    "retrosigmoid-linear": "linear",
    "retrosigmoid-c": "enclosing",
    "retrosigmoid-lazy-s": "linear",
    "suboccipital-midline": "linear",
    "suboccipital-paramedian-u": "enclosing",
    "far-lateral-hockey": "enclosing",
    "far-lateral-retroauricular": "linear",
    "far-lateral-horseshoe": "enclosing",
    "scit-paramedian-linear": "linear",
    "scit-midline-linear": "linear",
    "endonasal-natural": "endonasal",
    "trauma-rqm": "enclosing",
    "trauma-extended-rqm": "enclosing",
}
PEDICLE_VARIANTS = {
    "trauma-rqm", "trauma-extended-rqm", "oz-frontotemporal", "oz-hemicoronal", "subtemporal-qmark",
    "kawase-qmark", "mod-subtemporal-ext-qmark", "pterional-standard",
    "insular-frontotemporal", "insular-posterior-qmark", "lso-hernesniemi",
    "lso-short-frontotemporal", "mlso-extended-hairline", "subfrontal-unilateral", "pterional-mini",
    "subtemporal-horseshoe", "kawase-horseshoe", "mod-subtemporal-arch",
}
PREAURICULAR_VARIANTS = {
    "pterional-standard", "oz-frontotemporal", "oz-hemicoronal", "insular-frontotemporal",
    "insular-posterior-qmark", "subtemporal-horseshoe", "subtemporal-linear",
    "kawase-horseshoe", "mod-subtemporal-arch",
    "trauma-rqm", "trauma-extended-rqm", "subfrontal-bicoronal",
}
TEMPORAL_VARIANTS = {
    "subtemporal-horseshoe", "subtemporal-linear", "subtemporal-qmark", "mod-subtemporal-ext-qmark",
    "mod-subtemporal-arch", "kawase-horseshoe", "kawase-qmark",
}
ENCLOSING_TEMPORAL_VARIANTS = TEMPORAL_VARIANTS - {"subtemporal-linear"}
TEMPORAL_QMARK_VARIANTS = {"subtemporal-qmark", "kawase-qmark", "mod-subtemporal-ext-qmark"}
OZ_VARIANTS = {"oz-frontotemporal", "oz-hemicoronal"}
TURN_LIMITS = {
    "pterional-standard": 12., "oz-frontotemporal": 14., "oz-hemicoronal": 14.,
    "insular-frontotemporal": 14., "insular-posterior-qmark": 15., "trauma-rqm": 12.,
    "trauma-extended-rqm": 12., "far-lateral-hockey": 20., "far-lateral-retroauricular": 12., "endonasal-natural": 30.,
    **{variant: 15. for variant in TEMPORAL_VARIANTS},
}
KEYHOLE_REQUIRED = {
    "pterional-standard", "oz-frontotemporal", "oz-hemicoronal", "insular-frontotemporal",
    "insular-posterior-qmark", "trauma-rqm", "trauma-extended-rqm",
}
KEYHOLE_REPORTED = KEYHOLE_REQUIRED | {"lso-hernesniemi", "lso-short-frontotemporal", "mlso-extended-hairline"}
KEYHOLE_MINIMUMS = {
    **dict.fromkeys(KEYHOLE_REQUIRED, 120.),
    **dict.fromkeys(OZ_VARIANTS, 150.),
    "pterional-standard": 135.,
    "trauma-rqm": 135.,
    "trauma-extended-rqm": 140.,
    "insular-frontotemporal": 125.,
    "insular-posterior-qmark": 130.,
}
TIGHT_ARCS = {
    "aih-horseshoe", "insular-posterior-qmark", "subtemporal-horseshoe",
    "subtemporal-qmark", "mod-subtemporal-ext-qmark", "kawase-qmark",
    "kawase-horseshoe", "retrosigmoid-c", "suboccipital-paramedian-u",
    "far-lateral-hockey", "far-lateral-horseshoe", "trauma-rqm", "trauma-extended-rqm",
}
REQUIRED_OVERRIDES = {
    "pterional-mini", "mlso-eyebrow-lateral", "subfrontal-eyebrow",
    "subfrontal-bicoronal", "insular-posterior-qmark", "subtemporal-linear", "trauma-extended-rqm",
}
# Index refers to the order of the authored incision points.
BLOCKED_LINEAR_ENDS = {"subtemporal-linear": 0, "suboccipital-midline": 1}


@dataclass
class ProjectedVariant:
    approach_id: str
    variant_id: str
    incision: list
    pedicle: list
    flap: list
    burr_holes: list
    drilling: list
    drilling_label: dict | None
    metrics: dict


def _view_axes(normal):
    # Keep superior up unless the flap faces almost directly superior.
    up = np.array([0., 0., 1.]) if abs(normal[2]) < .95 else np.array([0., 1., 0.])
    right = np.cross(up, normal)
    right /= np.linalg.norm(right)
    return np.array([right, np.cross(normal, right)])


def orthographic_normal(flap):
    if not len(flap):
        return np.array([0., 1., 0.])
    centered = np.asarray(flap) - np.mean(flap, axis=0)
    normal = np.cross(centered, np.roll(centered, -1, axis=0)).sum(axis=0)
    if normal @ (np.mean(flap, axis=0) - ATLAS_CENTER) < 0:
        normal = -normal
    return normal / np.linalg.norm(normal)


def _azimuthal_frame(flap):
    normal = np.mean(flap, axis=0) - ATLAS_CENTER
    normal /= np.linalg.norm(normal)
    return normal, _view_axes(normal)


def _azimuthal(points, normal, axes):
    rays = np.asarray(points) - ATLAS_CENTER
    transverse = rays @ axes.T
    lateral = np.linalg.norm(transverse, axis=1)
    forward = rays @ normal
    if np.any((lateral < 1e-9) & (forward <= 0)):
        raise ValueError("Azimuthal projection is undefined at the antipode or origin")
    theta = np.arctan2(lateral, forward)
    scale = np.divide(PROJECTION_RADIUS * theta, lateral, out=np.zeros_like(theta), where=lateral > 0)
    return transverse * scale[:, None]


def _middle_fossa_floor(flap, anterior_band=(-20., 30.)):
    outline = LineString(np.r_[flap, flap[:1]][:, 1:])
    # Include interior vertices as well as the ends of the floor band.
    lo, hi = anterior_band
    ap_samples = np.r_[lo, hi, flap[(flap[:, 1] > lo) & (flap[:, 1] < hi), 1]]
    heights = []
    for ap in ap_samples:
        rim = shapely.get_coordinates(outline.intersection(LineString([(ap, -150.), (ap, 120.)])))
        if not len(rim):
            raise ValueError(f"Temporal flap does not reach the middle fossa floor at Y={ap:g}")
        heights.append(rim[:, 1].min())
    return min(heights), max(heights)


def _at_zygomatic_foot(point, temporal_arch=False):
    x, y, z = point
    y_max, z_min = (22., -60.) if temporal_arch else (18., -63.)
    return abs(x) >= 78. and 10. <= y <= y_max and z_min <= z <= -50.


def _verify_pitanguy_and_preauricular(approach_id, variant_id, incision):
    category = VARIANT_CATEGORIES[variant_id]
    if category in {"eyebrow", "endonasal"}:
        return
    _, y, z = np.asarray(incision).T
    temporal = variant_id in ENCLOSING_TEMPORAL_VARIANTS
    if temporal or variant_id in RQM_VARIANTS:
        # Atlas landmarks below the tragus (Y=5, Z=-70) and above the lateral brow
        # (Y=75, Z=-12), with a 3.5 mm posterior buffer in Y.
        pitanguy_y = 5. + (z + 70.) * (70. / 58.) - 3.5
        danger = (z < -30.) & (y > pitanguy_y)
    else:
        danger = (z < -35.) & (y > 24.)
    if np.any(danger | ((y > 0.) & (z < -64.))):
        raise ValueError(f"{approach_id}/{variant_id}: incision enters the cheek or Pitanguy danger zone")
    if variant_id in PREAURICULAR_VARIANTS:
        feet = [incision[0], incision[-1]] if category == "bicoronal" else [incision[0]]
        if not all(_at_zygomatic_foot(point, temporal_arch=temporal) for point in feet):
            raise ValueError(f"{approach_id}/{variant_id}: unsafe preauricular foot {feet}")


def _auricular_root_band(skin, auricles, side_sign=1):
    """Measure the ipsilateral auricular attachment footprint [y_min, y_max, crown_z]."""
    verts = auricles.vertices[auricles.vertices[:, 0] * side_sign > 0]
    _, distances, _ = closest_point(skin, verts)
    root = verts[distances < 2.5]
    return float(root[:, 1].min()), float(root[:, 1].max()), float(root[:, 2].max())


def _clip_y_band_min_z(points, y_min, y_max, *, closed=False):
    """Clip polyline/loop segments to [y_min, y_max] and return minimum Z inside the band."""
    pts = np.asarray(points, dtype=float)
    pairs = list(zip(pts, np.roll(pts, -1, axis=0))) if closed else list(zip(pts[:-1], pts[1:]))
    z_values = []
    for a, b in pairs:
        y0, y1 = a[1], b[1]
        dy = y1 - y0
        if abs(dy) < 1e-12:
            if y_min <= y0 <= y_max:
                z_values.extend((float(a[2]), float(b[2])))
            continue
        t0 = (y_min - y0) / dy
        t1 = (y_max - y0) / dy
        lo, hi = max(0., min(t0, t1)), min(1., max(t0, t1))
        if lo <= hi + 1e-12:
            lo = min(1., max(0., lo))
            hi = min(1., max(0., hi))
            z_values.append(float(a[2] + lo * (b[2] - a[2])))
            z_values.append(float(a[2] + hi * (b[2] - a[2])))
    if not z_values:
        return None
    return min(z_values)


def _closest_points_on_rim(rim, points):
    rim = np.asarray(rim)
    edges = np.roll(rim, -1, axis=0) - rim
    offsets = np.asarray(points)[:, None, :] - rim
    along = np.clip(np.einsum("ijk,jk->ij", offsets, edges) / np.einsum("ij,ij->i", edges, edges), 0., 1.)
    displacements = along[:, :, None] * edges
    distances = np.linalg.norm(offsets - displacements, axis=-1)
    rows = np.arange(len(points))
    nearest = distances.argmin(axis=1)
    return rim[nearest] + displacements[rows, nearest], distances[rows, nearest]


def _rim_clearance(path, rim):
    """Minimum distance between a 3D incision section and the closed bony rim."""
    arc = _arc_lengths(path)
    samples = _resample(path, arc, np.linspace(0., arc[-1], int(np.ceil(arc[-1] / .1)) + 1))
    return _closest_points_on_rim(rim, samples)[1].min()


def _snap_burr_holes_to_rim(skull, flap, burr_holes, lock_vertices=False):
    """Seat each authored hole on the closed rim at the skull surface offset."""
    if not burr_holes:
        raise ValueError("A craniotomy requires burr holes on the flap rim")
    if lock_vertices:
        # These guides are already projected as flap anchors. Keep their rim
        # vertices so a second projection cannot move a hole across a ridge.
        vertices = np.asarray(flap)
        distances = np.linalg.norm(vertices - np.asarray(burr_holes)[:, None], axis=2)
        indices = distances.argmin(axis=1)
        if len(np.unique(indices)) != len(burr_holes):
            raise ValueError("Burr hole anchors must occupy distinct flap vertices")
        snapped = vertices[indices].tolist()
    else:
        closest, _ = _closest_points_on_rim(flap, burr_holes)
        snapped = _project(skull, closest, .5)
    maximum = _closest_points_on_rim(flap, snapped)[1].max()
    if maximum > .5:
        raise ValueError(f"burrRimMax={maximum:.6f} mm exceeds 0.5 mm")
    travel = np.linalg.norm(np.asarray(snapped) - burr_holes, axis=1).max()
    if travel >= 1.:
        raise ValueError(f"Burr hole seed moves {travel:.6f} mm; author it within 1 mm of the projected rim")
    return snapped


def _verify_bony_eac(flap):
    if len(flap):
        x, y, z = np.asarray(flap).T
        overlap = (np.abs(x) > 65.) & (y >= -24.) & (y <= 2.) & (z >= -96.) & (z <= -51.)
        if overlap.any():
            raise ValueError(f"{overlap.sum()} bone outline vertices enter the bony EAC zone")


def _verify_keyhole_angle(incision, keyhole, minimum=None):
    """Measure the opening between the projected endpoints at the keyhole."""
    vectors = np.asarray(incision)[[0, -1]] - keyhole
    normal = keyhole - ATLAS_CENTER
    radius = np.linalg.norm(normal)
    if not np.isfinite(radius) or radius < 1e-9:
        raise ValueError("The keyhole landmark does not define a tangent plane")
    normal /= radius
    tangent = vectors - (vectors @ normal)[:, None] * normal

    def angle(rays):
        lengths = np.linalg.norm(rays, axis=1)
        if not np.isfinite(lengths).all() or np.any(lengths < 1e-9):
            raise ValueError("Keyhole angle is undefined for the incision endpoints")
        cosine = rays[0] @ rays[1] / lengths.prod()
        return float(np.degrees(np.arccos(np.clip(cosine, -1., 1.))))

    angle_3d, angle_tangent = angle(vectors), angle(tangent)
    if minimum is not None and not (angle_3d > minimum and angle_tangent > minimum):
        raise ValueError(f"Keyhole angles {angle_3d:.2f}° (3D) and {angle_tangent:.2f}° (tangent) "
                         f"must both exceed {minimum:g}°")
    return angle_3d, angle_tangent


def _reflect_mesh_x(mesh):
    """Mirror a triangle mesh across RAS X=0 while keeping outward triangle winding."""
    verts = mesh.vertices.copy()
    verts[:, 0] = -verts[:, 0]
    faces = mesh.faces[:, ::-1].copy()
    return trimesh.Trimesh(vertices=verts, faces=faces, process=False)


def _catmull_rom_centripetal_segment(p0, p1, p2, p3, step_mm=0.1):
    """Evaluate closed centripetal Catmull-Rom segment matching Three.js CatmullRomCurve3."""
    def tj(ti, pa, pb):
        return ti + max(1e-6, float(np.linalg.norm(pb - pa)) ** 0.5)

    t0 = 0.0
    t1 = tj(t0, p0, p1)
    t2 = tj(t1, p1, p2)
    t3 = tj(t2, p2, p3)
    seg_len = float(np.linalg.norm(p2 - p1))
    count = max(8, int(np.ceil(seg_len / step_mm)) + 1)
    t = np.linspace(t1, t2, count)[:, None]
    a1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1
    a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
    a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
    b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
    b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
    return (t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2


def _signed_skull_gaps(skull, points):
    pts = np.asarray(points, dtype=float)
    nearest, distance, faces = closest_point(skull, pts)
    side = np.einsum("ij,ij->i", pts - nearest, skull.face_normals[faces])
    return np.where(side < 0, -distance, distance)


def _curve_min_signed_gaps(skull, contour, chord_step=0.12, spline_step=0.1):
    pts = np.asarray(contour, dtype=float)
    n = len(pts)
    chord_mins = []
    spline_mins = []
    chord_worsts = []
    spline_worsts = []
    for i in range(n):
        p0, p1, p2, p3 = pts[(i - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        seg_len = float(np.linalg.norm(p2 - p1))
        c_count = max(5, int(np.ceil(seg_len / chord_step)) + 1)
        ts = np.linspace(0.0, 1.0, c_count)[:, None]
        c_pts = p1 + (p2 - p1) * ts
        c_gaps = _signed_skull_gaps(skull, c_pts)
        ci = int(c_gaps.argmin())
        chord_mins.append(float(c_gaps[ci]))
        chord_worsts.append(c_pts[ci])

        s_pts = _catmull_rom_centripetal_segment(p0, p1, p2, p3, step_mm=spline_step)
        s_gaps = _signed_skull_gaps(skull, s_pts)
        si = int(s_gaps.argmin())
        spline_mins.append(float(s_gaps[si]))
        spline_worsts.append(s_pts[si])
    return np.array(chord_mins), np.array(spline_mins), np.array(chord_worsts), np.array(spline_worsts)


def _refine_and_cap_rqm_contour(skull, contour, *, offset=0.5, anchors=(), vertex_limit=MAX_FLAP_VERTICES, min_gap=0.025):
    """Ensure both straight chords and centripetal Catmull-Rom curves stay above exterior skull."""
    pts = np.asarray(contour, dtype=float)
    anchor_arr = np.asarray(anchors, dtype=float).reshape(-1, 3) if len(anchors) else np.empty((0, 3))
    is_anchor = lambda p: len(anchor_arr) > 0 and np.linalg.norm(anchor_arr - p, axis=1).min() < 1e-4

    for _ in range(8):
        c_min, s_min, c_worst, s_worst = _curve_min_signed_gaps(skull, pts)
        edge_min = np.minimum(c_min, s_min)
        bad = np.flatnonzero(edge_min < min_gap)
        if not len(bad) or len(pts) >= vertex_limit + 6:
            break
        inserts = []
        for idx in bad:
            cand_raw = c_worst[idx] if c_min[idx] <= s_min[idx] else s_worst[idx]
            cand = np.asarray(_project(skull, cand_raw, offset), dtype=float)
            p_prev, p_next = pts[idx], pts[(idx + 1) % len(pts)]
            if np.linalg.norm(cand - p_prev) > 0.25 and np.linalg.norm(cand - p_next) > 0.25:
                inserts.append((idx, cand))
        if not inserts:
            break
        for idx, cand in reversed(inserts[:max(1, vertex_limit + 6 - len(pts))]):
            pts = np.insert(pts, idx + 1, cand, axis=0)

    # Prune non-anchor vertices if over vertex_limit, preferring minimal chord distortion
    # while keeping both chord and Catmull-Rom clearance >= 0.020 mm.
    while len(pts) > vertex_limit:
        n = len(pts)
        candidates = []
        for i in range(n):
            if is_anchor(pts[i]):
                continue
            a, p, b = pts[(i - 1) % n], pts[i], pts[(i + 1) % n]
            ab = b - a
            ab_len2 = float(ab @ ab)
            t = 0.0 if ab_len2 < 1e-12 else float(np.clip(((p - a) @ ab) / ab_len2, 0.0, 1.0))
            dev = float(np.linalg.norm(p - (a + t * ab)))
            candidates.append((dev, i))
        candidates.sort()
        removed = False
        for _, idx in candidates:
            trial = np.delete(pts, idx, axis=0)
            c_min, s_min, _, _ = _curve_min_signed_gaps(skull, trial)
            if min(float(c_min.min()), float(s_min.min())) >= 0.020:
                pts = trial
                removed = True
                break
        if not removed:
            raise ValueError(f"Unable to prune RQM contour to <= {vertex_limit} vertices while maintaining clearance")
    return pts.round(6).tolist()


def _closest_polyline_point_distance(polyline, point):
    pts = np.asarray(polyline, dtype=float)
    edges = np.roll(pts, -1, axis=0) - pts
    len2 = np.einsum("ij,ij->i", edges, edges)
    offsets = np.asarray(point, dtype=float) - pts
    t = np.clip(np.einsum("ij,ij->i", offsets, edges) / np.maximum(len2, 1e-12), 0., 1.)
    closest = pts + t[:, None] * edges
    return float(np.linalg.norm(closest - point, axis=1).min())


def _verify_flap_incision(approach_id, variant_id, shape, incision, flap, extra):
    """Validate the finished (surface-projected) geometry in atlas millimeters."""
    def require(condition, detail):
        if not condition:
            raise ValueError(f"{approach_id}/{variant_id}: {detail}")

    require(variant_id in VARIANT_CATEGORIES, "missing geometric category")
    category = VARIANT_CATEGORIES[variant_id]
    pedicle = extra.get("pedicle", [])
    require(not len(pedicle) or (category == "enclosing" and variant_id in PEDICLE_VARIANTS),
            "unexpected anatomical pedicle")
    metrics = {"category": category, "insideFraction": None, "crossings": None, "minGap": None,
               "p75": None, "offset": None, "extStart": None, "extEnd": None,
               "halfWidth": None, "override": bool(extra.get("override"))}
    if category == "endonasal":
        require(shape == "endonasal" and len(flap) == 0 and not extra.get("burr_holes"),
                "endonasal access must have no external flap or burr holes")
        return metrics
    require(3 <= len(flap) <= MAX_FLAP_VERTICES, f"flap needs 3–{MAX_FLAP_VERTICES} vertices")
    require(variant_id not in REQUIRED_OVERRIDES or metrics["override"], "dedicated bone flap required")
    flap = np.asarray(flap)
    incision = np.asarray(incision)
    is_rqm = variant_id in RQM_VARIANTS
    extended = variant_id == "trauma-extended-rqm"
    if is_rqm:
        require(shape == "question-mark" and metrics["override"] == extended,
                "standard and extended RQM must use the base and dedicated flaps respectively")
        require(len(extra["burr_holes"]) == 5, "RQM flap must have five rim burr holes")
    if variant_id in ENCLOSING_TEMPORAL_VARIANTS:
        def project(points):
            return np.asarray(points)[:, 1:]  # True lateral (+X): RAS Y, Z.
    else:
        normal, axes = _azimuthal_frame(flap)

        def project(points):
            return _azimuthal(points, normal, axes)

    flap_xy = project(flap)
    incision_xy = project(incision)
    window = Polygon(flap_xy)
    line = LineString(incision_xy)
    require(window.is_valid and window.area > 0, "flap outline is invalid in the containment projection")
    require(line.is_simple and line.length > 0, "incision outline is invalid in the containment projection")
    if variant_id in OZ_VARIANTS:
        require(incision[-1, 0] <= -24. and incision[-1, 2] >= 38.,
                "incision must reach the contralateral mid-pupillary hairline")
    if variant_id == "pterional-mini":
        length = _arc_lengths(incision)[-1]
        width, height = np.ptp(flap @ _view_axes(orthographic_normal(flap)).T, axis=0)
        require(shape == "curvilinear" and len(pedicle) >= 3, "mini incision needs a curvilinear arc and pedicle")
        require(60. <= length <= 85., f"mini incision length {length:.2f} mm outside 60–85 mm")
        require(36. <= width <= 44. and 32. <= height <= 40.,
                f"mini flap extent {width:.2f} × {height:.2f} mm outside 36–44 × 32–40 mm")
        metrics.update(length=length, width=width, height=height)
    if approach_id == "anterior-interhemispheric":
        require(flap[:, 1].min() <= 12. and flap[:, 1].max() >= 44. and flap[:, 0].min() <= -8.,
                "flap must straddle Bregma and reach the superior sagittal sinus")
    if variant_id in TEMPORAL_VARIANTS:
        posterior = -4. if approach_id == "subtemporal-kawase" else -10.
        require(flap[:, 1].min() <= posterior and flap[:, 1].max() >= 26.,
                "temporal flap must span the EAC with anterior predominance")
        floor_anterior = 18. if variant_id in ENCLOSING_TEMPORAL_VARIANTS else 26.
        floor_min, floor_max = _middle_fossa_floor(flap, anterior_band=(posterior, floor_anterior))
        require(-50.5 <= floor_min <= floor_max <= -45.,
                f"middle fossa floor Z {floor_min:.2f} to {floor_max:.2f} mm outside −50.5 to −45 mm")
        metrics.update(floorMin=floor_min, floorMax=floor_max)
    if variant_id in ENCLOSING_TEMPORAL_VARIANTS:
        require(len(extra["burr_holes"]) == 3, "temporal flap must have three rim burr holes")
        ap_min, ap_max = incision[:, 1].min(), incision[:, 1].max()
        crown = incision[:, 2].max()
        if variant_id in TEMPORAL_QMARK_VARIANTS:
            require(len(pedicle) >= 3, "temporal question mark requires an anatomical pedicle")
            require(-52. <= ap_min <= -42. and 44. <= ap_max <= 52. and 22. <= crown <= 30.,
                    "temporal question mark must stay within its compact lateral envelope")
        else:
            require(-50. <= ap_min <= -42. and ap_max <= 44. and 14. <= crown <= 20.,
                    "temporal arch must stay behind the hairline and above the pinna")
    if approach_id == "retrosigmoid":
        # In lateral RAS view the superior rim borders the inferior transverse
        # silhouette, while the anterior rim tracks the forward-curving sigmoid sinus.
        require(-48. <= flap[:, 2].max() <= -46.8 and -64. <= flap[:, 1].max() <= -59.
                and 25. <= float(np.ptp(flap[:, 1])) <= 35. and 24. <= float(np.ptp(flap[:, 2])) <= 32.,
                "retrosigmoid rim must border both sinus silhouettes with full AP/vertical CPA exposure")
        require(len(extra["burr_holes"]) == 1, "retrosigmoid requires one junction burr hole")
        _, y, z = extra["burr_holes"][0]
        require(-70. <= y <= -68.42 and -51. <= z <= -49.,
                "retrosigmoid burr hole must sit at the anterior-superior rim corner")
        drilling = np.asarray(extra["drilling"]).reshape(-1, 3)
        require(len(drilling) >= 3 and drilling[:, 2].max() <= -45.5 and drilling[:, 1].max() <= -56.,
                "retrosigmoid mastoid/sinus-edge drilling must stay below the transverse sinus")
        if variant_id == "retrosigmoid-c":
            require(incision[:, 1].min() >= -106., "retrosigmoid C incision extends too far posteriorly")
    if approach_id == "far-lateral":
        require(flap[:, 2].max() <= -48., "far-lateral flap must stay below the transverse sinus")
        require(np.any((flap[:, 0] <= 14.) & (flap[:, 2] <= -86.)),
                "inferomedial flap edge must reach the posterolateral foramen magnum rim")
    if variant_id == "far-lateral-hockey":
        require(-44. <= incision[:, 2].max() <= -40., "hockey-stick crown must track the superior nuchal line")
    if variant_id == "far-lateral-horseshoe":
        require(incision[:, 2].max() <= -40., "far-lateral horseshoe crown extends too high")
    if variant_id == "suboccipital-paramedian-u":
        require(flap[:, 2].max() <= -47.5, "paramedian suboccipital flap must stay below the transverse sinus")
    if variant_id == "scit-paramedian-linear":
        require(flap[:, 0].min() >= 4., "paramedian SCIT flap must stay lateral to the midline")
    # Counting intersecting flap edges detects tangencies and overlaps too.
    edges = shapely.linestrings(np.stack((flap_xy, np.roll(flap_xy, -1, axis=0)), axis=1))
    metrics["crossings"] = int(shapely.intersects(edges, line).sum())
    metrics["minGap"] = line.distance(window)

    if category == "enclosing":
        require(not is_rqm or len(pedicle) >= 3, "RQM requires an anatomical pedicle")
        boundary = incision_xy
        if len(pedicle):
            require(len(pedicle) >= 3 and np.array_equal(pedicle[0], incision[-1])
                    and np.array_equal(pedicle[-1], incision[0]),
                    "anatomical pedicle must join the incision end back to its start")
            boundary = np.r_[boundary, project(pedicle)[1:-1]]
            metrics["closure"] = "anatomical"
        region = Polygon(boundary)
        require(region.is_valid and region.area > 0, "incision and pedicle do not form a simple region")
        require(metrics["crossings"] == 0, f"{metrics['crossings']} flap edges intersect the incision")
        if is_rqm:
            require(region.covers(window) and window.difference(region).area <= 1e-8,
                    "RQM azimuthal flap extends outside incision+pedicle region")
            require(region.exterior.distance(window) >= 2.,
                    f"RQM azimuthal boundary clearance {region.exterior.distance(window):.2f} mm < 2 mm")
            metrics["insideFraction"] = 1.0
        else:
            metrics["insideFraction"] = float(shapely.covers(region, shapely.points(flap_xy)).mean())
            require(metrics["insideFraction"] == 1. and region.covers(window),
                    f"flap outside pedicle region (insideFraction={metrics['insideFraction']:.3f})")
        middle = shapely.line_interpolate_point(line, np.linspace(.15, .85, 141), normalized=True)
        metrics["p75"] = float(np.percentile(shapely.distance(middle, window), 75))
        has_start_foot = _at_zygomatic_foot(incision[0])
        has_end_foot = _at_zygomatic_foot(incision[-1])
        if is_rqm:
            require(has_start_foot, "RQM must start at the zygomatic foot")
            ap, height = incision[:, 1:].T
            posterior = ap < POSTERIOR_HELIX_Y
            posterior_min, posterior_max = (-117., -107.) if extended else (-105., -95.)
            require(posterior_min <= ap.min() <= posterior_max and not posterior[-1],
                    f"RQM posterior incision Y {ap.min():.2f} mm outside {posterior_min:g} to {posterior_max:g} mm")
            metrics["incisionAPMin"] = float(ap.min())
            crown = (height >= 80.) & (ap >= -60.)
            medial_min, medial_max = (10., 55.) if extended else (25., 55.)
            require(crown.any() and np.all((np.abs(incision[crown, 0]) >= medial_min)
                                           & (np.abs(incision[crown, 0]) <= medial_max)),
                    "RQM crown must follow the parasagittal scalp")
            hairline_pts = extra.get("hairline")
            require(hairline_pts is not None, "RQM requires ipsilateral hairline contour")
            endpoint_hairline_gap = _closest_polyline_point_distance(hairline_pts, incision[-1])
            require(endpoint_hairline_gap <= 2.0,
                    f"RQM frontal endpoint is {endpoint_hairline_gap:.2f} mm from hairline (> 2.0 mm)")
            metrics["hairlineGap"] = float(endpoint_hairline_gap)
            require(height[posterior].min() >= -26. and height[posterior].max() >= 50.,
                    "RQM must sweep upward above the posterior helix")
            sagittal = LineString(incision[:, 1:])
            sagittal_window = Polygon(flap[:, 1:])
            sagittal_region = Polygon(np.r_[incision, np.asarray(pedicle)[1:-1]][:, 1:])
            drilling_pts = np.asarray(extra["drilling"]).reshape(-1, 3)
            drill_xy = Polygon(project(drilling_pts))
            drill_sag = Polygon(drilling_pts[:, 1:])
            require(sagittal_window.is_valid and sagittal_region.is_valid
                    and drill_xy.is_valid and drill_sag.is_valid, "invalid RQM sagittal outline")
            drill_edges = shapely.linestrings(np.stack((project(drilling_pts), np.roll(project(drilling_pts), -1, axis=0)), axis=1))
            require(int(shapely.intersects(drill_edges, line).sum()) == 0,
                    "RQM drilling zone intersects the incision")
            for name_proj, reg, win, drl in (
                ("azimuthal", region, window, drill_xy),
                ("lateral YZ", sagittal_region, sagittal_window, drill_sag),
            ):
                require(reg.covers(win) and win.difference(reg).area <= 1e-8,
                        f"RQM {name_proj}: region does not cover bone flap")
                require(reg.covers(drl) and drl.difference(reg).area <= 1e-8,
                        f"RQM {name_proj}: region does not cover drilling zone")
                require(win.covers(drl) and drl.difference(win).area <= 1e-8,
                        f"RQM {name_proj}: bone flap does not cover drilling zone")
            require(sagittal.distance(sagittal_window) >= 2.0,
                    f"RQM lateral sagittal boundary clearance {sagittal.distance(sagittal_window):.2f} mm < 2 mm")
            planar_arc = _arc_lengths(incision[:, 1:])
            ras_arc = _arc_lengths(incision)
            foot_end = np.interp(.1 * ras_arc[-1], ras_arc, planar_arc)
            foot_samples = np.r_[planar_arc[planar_arc < foot_end], foot_end]
            foot_gap = _rim_clearance(_resample(incision, planar_arc, foot_samples), flap)
            require(foot_gap >= 6., f"RQM protected footGap {foot_gap:.2f} mm < 6 mm")
            body_samples = np.r_[foot_end, planar_arc[planar_arc > foot_end]]
            body_gap = float(_rim_clearance(_resample(incision, planar_arc, body_samples), flap))
            min_body = 8. if extended else 10.
            require(body_gap >= min_body, f"RQM bodyGap {body_gap:.2f} mm < {min_body:g} mm")
            metrics.update(footGap=foot_gap, bodyGap=body_gap)
        if variant_id in ENCLOSING_TEMPORAL_VARIANTS:
            minimum = 8. if variant_id in TEMPORAL_QMARK_VARIANTS else 6.
            require(metrics["minGap"] >= minimum,
                    f"true lateral flap gap {metrics['minGap']:.2f} mm < {minimum:g} mm")
            rim_gap = _rim_clearance(incision, flap)
            require(rim_gap >= 10., f"full incision 3D rim gap {rim_gap:.2f} mm < 10 mm")
            metrics["rimGap3D"] = rim_gap
        elif not is_rqm and (has_start_foot or has_end_foot):
            # Map the 10% zygomatic foot split from RAS onto the projected polyline.
            ras_arc = _arc_lengths(incision)
            planar_arc = _arc_lengths(incision_xy)
            fractions = np.array([.1 if has_start_foot else 0., .9 if has_end_foot else 1.])
            start, end = np.interp(ras_arc[-1] * fractions, ras_arc, planar_arc) / planar_arc[-1]
            body_gap = substring(line, start, end, normalized=True).distance(window)
            require(body_gap >= 10., f"incision body gap {body_gap:.2f} mm < 10 mm")
            foot_gaps = [substring(line, lo, hi, normalized=True).distance(window)
                         for lo, hi in ((0., start), (end, 1.)) if lo < hi]
            foot_gap = min(foot_gaps)
            require(foot_gap >= 6., f"zygomatic foot gap {foot_gap:.2f} mm < 6 mm")
            metrics.update(bodyGap=body_gap, footGap=foot_gap)
        elif variant_id in POSTERIOR_GAP_RANGES:
            minimum, maximum = POSTERIOR_GAP_RANGES[variant_id]
            require(minimum <= metrics["minGap"] <= maximum,
                    f"flap gap {metrics['minGap']:.2f} mm outside {minimum:g}–{maximum:g} mm")
        elif not is_rqm:
            minimum = 10.
            if approach_id == "anterior-interhemispheric":
                minimum = 12.
            elif variant_id == "pterional-mini":
                minimum = 9.
            require(metrics["minGap"] >= minimum, f"flap gap {metrics['minGap']:.2f} mm < {minimum:g} mm")
        # The midline hockey-stick climbs above the inion before turning
        # toward a unilateral flap, increasing clearance along its midline leg.
        max_p75 = 45. if variant_id == "far-lateral-hockey" else 35.
        require(variant_id not in TIGHT_ARCS or metrics["p75"] <= max_p75,
                f"middle-70% clearance p75 {metrics['p75']:.2f} mm > {max_p75:g} mm")
        if is_rqm:
            # Allow the shallow dip behind the pinna before the arc climbs.
            posterior_approach = height[np.flatnonzero(posterior)[0]:ap.argmin() + 1]
            rising_arc = posterior_approach[posterior_approach.argmin():]
            require(np.all(np.diff(rising_arc) >= 0.), "RQM must rise continuously behind the helix")
            # Include the crown, up to the turn down toward the frontal hairline.
            transition = posterior & (height < extra["burr_holes"][4][2])
            outer_arc = (posterior & ~transition) | ((height >= 50.) & (ap <= 65.))
            arc_gaps = _closest_points_on_rim(flap, incision[outer_arc])[1]
            arc_min, arc_max = (8., 25.) if extended else (10., 27.)
            require(arc_gaps.min() >= arc_min and arc_gaps.max() <= arc_max,
                    f"RQM superior/posterior arc gap {arc_gaps.min():.2f} to {arc_gaps.max():.2f} mm")
            metrics.update(arcGapMin=arc_gaps.min(), arcGapMax=arc_gaps.max(),
                           posteriorArcZMin=height[posterior].min(), posteriorArcZMax=height[posterior].max())
        elif variant_id == "insular-frontotemporal":
            require(incision[:, 1].min() >= -14., "insular hairline arc extends too far posteriorly")
        elif variant_id == "subfrontal-unilateral":
            require(15. <= metrics["minGap"] <= 24. and 56. <= incision[:, 2].max() <= 60.,
                    "unilateral subfrontal arc must stay within the compact clearance and height ranges")
    elif category == "linear":
        samples = shapely.get_coordinates(shapely.line_interpolate_point(line, np.linspace(0, 1, 101),
                                                                         normalized=True))
        mean = samples.mean(axis=0)
        _, _, axes_fit = np.linalg.svd(samples - mean, full_matrices=False)
        along, across = axes_fit
        if along @ (incision_xy[-1] - incision_xy[0]) < 0:
            along = -along
        center = np.asarray(window.centroid.coords[0])
        flap_along = (flap_xy - mean) @ along
        across_flap = (flap_xy - center) @ across
        endpoints = (incision_xy[[0, -1]] - mean) @ along
        offset = abs((center - mean) @ across)
        extensions = [flap_along.min() - endpoints[0], endpoints[1] - flap_along.max()]
        if variant_id == "subtemporal-linear":
            # Drake terminates at the zygoma. Its inferior extension is the
            # RAS height to the floor, where the lateral skull curves inward.
            extensions[0] = flap[:, 2].min() - incision[0, 2]
        elif variant_id == "far-lateral-retroauricular":
            # The incision continues onto the neck toward C2. Measure its
            # inferior extension in RAS height to avoid angular compression.
            extensions[1] = flap[:, 2].min() - incision[-1, 2]
        width = np.abs(across_flap).max()
        metrics.update(offset=offset, extStart=extensions[0], extEnd=extensions[1], halfWidth=width)
        max_offset = 3.5 if variant_id in POSTERIOR_CENTERED_INCISIONS else 8.
        require(offset <= max_offset, f"linear centroid offset {offset:.2f} mm > {max_offset:g} mm")
        require(line.crosses(window), "linear incision does not cross the flap interior")
        for end, extension in enumerate(extensions):
            minimum = 5. if BLOCKED_LINEAR_ENDS.get(variant_id) == end else 10.
            require(extension >= minimum, f"linear extension at end {end + 1}: {extension:.2f} mm < {minimum:g} mm")
        maximum = 32. if variant_id == "suboccipital-midline" else 30.
        require(width <= maximum, f"linear half-width {width:.2f} mm > {maximum:g} mm")
    elif category == "eyebrow":
        order = np.argsort(incision_xy[:, 0])
        brow_height = np.interp(flap_xy[:, 0], incision_xy[order, 0], incision_xy[order, 1])
        width, height = np.ptp(flap @ _view_axes(orthographic_normal(flap)).T, axis=0)
        require(incision[:, 0].min() >= 32. and np.all((-32. <= incision[:, 2]) & (incision[:, 2] <= -20.)),
                "unsafe eyebrow incision coordinates")
        require(np.all(flap_xy[:, 1] > brow_height) and metrics["crossings"] == 0,
                "keyhole flap must be entirely cranial to the eyebrow incision")
        require(3. <= metrics["minGap"] <= 12., f"eyebrow gap {metrics['minGap']:.2f} mm outside 3–12 mm")
        require(flap_xy[:, 0].min() >= incision_xy[:, 0].min() - 5.
                and flap_xy[:, 0].max() <= incision_xy[:, 0].max() + 5., "keyhole exceeds eyebrow span ±5 mm")
        require(30. <= width <= 36. and 18. <= height <= 22.,
                f"keyhole extent {width:.2f} × {height:.2f} mm outside the eyebrow limits")
        require(-28. <= flap[:, 2].min() <= -20., "keyhole inferior edge must be at the supraorbital rim")
        require(flap[:, 0].min() >= 26., "keyhole medial edge must be lateral to the supraorbital notch")
        metrics.update(width=width, height=height)
    elif category == "bicoronal":
        # Measure reflection in 3D so equal frontal silhouettes cannot hide
        # an AP asymmetry. Allow 3 mm for source atlas surface asymmetry.
        closed = np.r_[flap, flap[:1]]
        arc = _arc_lengths(closed)
        samples = _resample(closed, arc, np.linspace(0., arc[-1], int(np.ceil(arc[-1] / .25)) + 1))
        asymmetry = cKDTree(samples).query(samples * [-1., 1., 1.])[0].max()
        require(asymmetry <= 3., f"bifrontal reflection mismatch {asymmetry:.2f} mm > 3 mm")
        require(-28. <= flap[:, 2].min() <= -20., "bifrontal inferior edge must reach the supraorbital rim")
        sagittal = (incision[:, 1] - incision[:, 2]) / np.sqrt(2.)
        order = np.argsort(incision[:, 0])
        anterior = (flap[:, 1] - flap[:, 2]) / np.sqrt(2.) - np.interp(flap[:, 0], incision[order, 0], sagittal[order])
        require(anterior.min() >= 15. and metrics["minGap"] >= 15.,
                f"bifrontal anterior/inferior clearance {anterior.min():.2f} mm, gap {metrics['minGap']:.2f} mm")
        metrics["symmetry"] = asymmetry
        metrics["anteriorGap"] = anterior.min()
    if is_rqm:
        chart_ap, chart_vertical = np.ptp(flap[:, 1:], axis=0)
        medial_gap = np.abs(flap[:, 0]).min()
        floor_min, floor_max = _middle_fossa_floor(flap, anterior_band=(23., 28.))
        require(-50. <= floor_min <= floor_max <= -43.,
                f"RQM preauricular temporal floor Z {floor_min:.2f} to {floor_max:.2f} mm outside −50 to −43 mm")
        ap_range = (177., 190.) if extended else (160., 175.)
        vert_range = (126., 135.) if extended else (120., 126.)
        medial_range = (28., 34.) if extended else (38., 44.)
        require(ap_range[0] <= chart_ap <= ap_range[1]
                and vert_range[0] <= chart_vertical <= vert_range[1]
                and medial_range[0] <= medial_gap <= medial_range[1],
                f"RQM extent AP={chart_ap:.2f}, Z={chart_vertical:.2f}, medial={medial_gap:.2f} mm outside range")
        ear_band = extra["earBand"]
        y_min, y_max, crown_z = ear_band
        ear_flap_min_z = _clip_y_band_min_z(flap, y_min, y_max, closed=True)
        require(ear_flap_min_z is not None and ear_flap_min_z >= -29.,
                f"RQM bone flap enters auricular root band at Z={ear_flap_min_z}")
        ear_inc_min_z = _clip_y_band_min_z(incision, y_min, y_max, closed=False)
        require(ear_inc_min_z is not None and ear_inc_min_z > crown_z,
                f"RQM incision drops below auricular root crown Z={crown_z:.2f} ({ear_inc_min_z})")
        ap, height = flap[:, 1:].T
        front_range, rear_range = ((80., 86.), (-102., -96.)) if extended else ((74., 80.), (-92., -86.))
        require(front_range[0] <= ap.max() <= front_range[1] and rear_range[0] <= ap.min() <= rear_range[1],
                f"RQM frontal or posterior rim Y {ap.min():.2f} to {ap.max():.2f} mm outside range")
        require(0. <= height[ap.argmax()] <= 25., "RQM anterior rim must reach the low frontal convexity")
        require(np.all(height[ap >= 45.] > -40.), "RQM anterior-inferior rim must stay above the sphenoid wing")
        lateral_rim = Polygon(flap[:, 1:])
        require(lateral_rim.is_valid and lateral_rim.area >= .90 * lateral_rim.convex_hull.area,
                "RQM lateral rim must preserve a smooth cranial contour")
        drilling = np.asarray(extra["drilling"]).reshape(-1, 3)
        require(len(drilling) >= 3, "RQM flap must include a sphenoid-to-floor drilling ribbon")
        ribbon = Polygon(drilling[:, 1:])
        require(ribbon.is_valid and ribbon.area > 0. and drilling[:, 1].min() > y_max,
                f"RQM drilling must stay strictly anterior to auricular root Y={y_max:.2f} mm")
        metrics.update(chartAP=chart_ap, chartVertical=chart_vertical, medialGap=medial_gap,
                       floorMin=floor_min, floorMax=floor_max, flapAPMin=ap.min(), flapAPMax=ap.max(),
                       earFlapMinZ=ear_flap_min_z, earIncMinZ=ear_inc_min_z)
    return metrics


def format_metrics(metrics):
    def format_value(value):
        if value is None:
            return "n/a"
        return f"{value:.3f}" if isinstance(value, float) else str(value)

    return "  ".join(f"{name}={format_value(value)}" for name, value in metrics.items())


def _load_mesh(key):
    return trimesh.util.concatenate(list(load_ras_meshes(ATLAS / f"{key}.glb").values()))


def _posterior_sinuses(left=False):
    path = ATLAS / "dural_sinuses.glb"
    if not path.is_file():
        path = ATLAS / "veins_dural_sinuses.glb"
    meshes = load_ras_meshes(path)
    side = "Left" if left else "Right"
    names = (f"{side} Transverse sinus", f"{side} Sigmoid sinus", "Torcula")
    sinuses = [meshes[name] for name in names]
    if any(not mesh.is_watertight for mesh in sinuses):
        raise ValueError("Posterior sinus clearance requires closed sinus surfaces")
    return list(zip(names, sinuses))


def _verify_sinus_clearance(sinuses, variant, points, threshold=1.5, subject="burr holes"):
    points = np.asarray(points)
    minimum = np.inf
    for name, sinus in sinuses:
        _, distances, _ = closest_point(sinus, points)
        if distances.min() < threshold or section_membership(sinus, points).any():
            raise ValueError(f"{variant}: {subject} must be at least {threshold:g} mm outside the {name}")
        minimum = min(minimum, distances.min())
    return float(minimum)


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
    if variant_id == "far-lateral-retroauricular" and not 25. <= clearance <= 36.:
        raise ValueError(f"{approach_id}/{variant_id}: {clearance:.3f} mm auricle clearance, expected 25–36 mm")
    minimum = 8. if variant_id in TEMPORAL_QMARK_VARIANTS else (
        6. if variant_id in ENCLOSING_TEMPORAL_VARIANTS or variant_id in RQM_VARIANTS else 4.)
    if clearance < minimum:
        raise ValueError(f"{approach_id}/{variant_id}: {clearance:.3f} mm auricle clearance, requires {minimum:.1f} mm")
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


def _sample_incision(seeds):
    seeds = np.asarray(seeds, dtype=float)
    distance = _arc_lengths(seeds)
    dense_distance = np.unique(np.r_[np.linspace(0, distance[-1], int(np.ceil(distance[-1])) + 1), distance])
    dense = (CubicSpline(distance, seeds, bc_type="natural")(dense_distance)
             if len(seeds) >= 3 else _resample(seeds, distance, dense_distance))
    arc = _arc_lengths(dense)
    count = max(1, int(np.round(arc[-1] / 4.5))) + 1
    samples = _resample(dense, arc, np.linspace(0., arc[-1], count))
    samples[[0, -1]] = seeds[[0, -1]]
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


def _project_incision(skin, seeds, endpoint=None, smoothing_passes=1):
    projected = np.asarray(_project(skin, _sample_incision(seeds), 1.5))
    if endpoint is not None:
        projected[-1] = endpoint
    # Average on the surface, keeping both endpoints fixed.
    interior = np.arange(1, len(projected) - 1)
    for _ in range(smoothing_passes if len(interior) else 0):
        smoothed = .5 * projected[interior] + .25 * (projected[interior - 1] + projected[interior + 1])
        projected[interior] = _project(skin, smoothed, 1.5)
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


def _project_bone_flap(skull, seeds, offset=.5, sampling=(24, 36), vertex_limit=MAX_FLAP_VERTICES, anchors=()):
    if not seeds:
        return []
    closed = np.asarray([*seeds, seeds[0]], dtype=float)
    distance = _arc_lengths(closed)
    spline = CubicSpline(distance, closed, bc_type="periodic")
    parameters = np.linspace(0, distance[-1], int(np.ceil(distance[-1] * 2)) + 1)
    if anchors:
        if any(point not in seeds for point in anchors):
            raise ValueError("Burr hole seeds must be authored at vertices of the bone flap")
        anchored_parameters = distance[[seeds.index(point) for point in anchors]]
        parameters = np.union1d(parameters, anchored_parameters)
    dense = spline(parameters)
    arc = _arc_lengths(dense)
    vertex_count = int(np.clip(np.ceil(arc[-1] / 5.), *sampling))
    # Measure spacing after draping the spline over the skull. Project the
    # resampled vertices again because interpolation can cross the surface.
    probe_arc = np.linspace(0, arc[-1], vertex_count * 3 + 1)
    if anchors:
        anchored_arc = arc[np.searchsorted(parameters, anchored_parameters)]
        probe_arc = np.union1d(probe_arc, anchored_arc)
    probes = _resample(dense, arc, probe_arc)
    surface = np.asarray(_project(skull, probes, offset))
    arc = _arc_lengths(surface)
    sample_arc = np.linspace(0, arc[-1], vertex_count, endpoint=False)
    if anchors:
        anchored_arc = arc[np.searchsorted(probe_arc, anchored_arc)]
        delta = np.abs(sample_arc[:, None] - anchored_arc)
        clear = np.minimum(delta, arc[-1] - delta).min(axis=1) >= .4 * arc[-1] / vertex_count
        sample_arc = np.union1d(sample_arc[clear], anchored_arc)
    samples = _resample(surface, arc, sample_arc)
    projected = np.asarray(_project(skull, samples, offset))
    # The renderer connects vertices with chords. Refine spans that cross a
    # bony ridge while keeping the uniform sampling on the rest of the outline.
    fractions = np.linspace(.1, .9, 9)[None, :, None]
    while len(projected) < vertex_limit:
        edges = np.roll(projected, -1, axis=0) - projected
        probes = projected[:, None, :] + edges[:, None, :] * fractions
        flat = probes.reshape(-1, 3)
        nearest, distance, faces = closest_point(skull, flat)
        side = np.einsum("ij,ij->i", flat - nearest, skull.face_normals[faces])
        gaps = np.where(side < 0, -distance, distance).reshape(probes.shape[:2])
        edges_at_risk, probe_indices = np.nonzero(gaps < -.05)
        if not len(edges_at_risk):
            break
        candidates = np.asarray(_project(skull, probes[edges_at_risk, probe_indices], offset))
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
        selected = order[np.sort(first)[:vertex_limit - len(projected)]]
        projected = np.insert(projected, edges_at_risk[selected] + 1, candidates[selected], axis=0)
    if np.any(np.linalg.norm(projected - np.roll(projected, 1, axis=0), axis=1) < .001):
        raise ValueError("Bone flap projection contains coincident vertices")
    return projected.tolist()


def _project_hairline(skin, auricles, seeds):
    """Drape the closed scalp contour and check its drawn chords against the ears."""
    closed = np.asarray([*seeds, seeds[0]], dtype=float)
    distance = _arc_lengths(closed)
    spline = CubicSpline(distance, closed, bc_type="periodic")
    samples = spline(np.linspace(0., distance[-1], 96, endpoint=False))
    hairline = np.asarray(_project(skin, samples, 1.2))
    edges = np.r_[hairline, hairline[:1]]
    arc = _arc_lengths(edges)
    checks = _resample(edges, arc, np.linspace(0., arc[-1], int(np.ceil(arc[-1] / .25)) + 1))
    _, ear_distances, _ = closest_point(auricles, checks)
    if ear_distances.min() < 1.:
        raise ValueError(f"Hairline only clears the auricles by {ear_distances.min():.3f} mm")
    return hairline.tolist()


def _project_drilling(skull, fields):
    if not (fields.keys() & DRILLING_FIELDS):
        return [], None
    points, label = fields.get("boneDrillingRas"), fields.get("boneDrillingLabel")
    if (not isinstance(label, dict) or label.keys() != {"zh", "en"} or
            any(not isinstance(value, str) or not value.strip() or re.search(r"[()（）]", value)
                for value in label.values())):
        raise ValueError("Drilling requires a bilingual label without parentheses")
    if not isinstance(points, list) or len(points) < 3 or points[0] == points[-1]:
        raise ValueError("Drilling requires at least three controls with implicit polygon closure")
    drilling = _project_bone_flap(skull, points, offset=.55, sampling=(16, 28), vertex_limit=32)
    _verify_bony_eac(drilling)
    outline = Polygon(np.asarray(drilling) @ _view_axes(orthographic_normal(drilling)).T)
    if not outline.is_valid or not outline.area > 0.:
        raise ValueError("Drilling outline must be a simple polygon with non-empty area")
    return drilling, label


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


def _project_rqm_flap_and_holes(skull, flap_seeds, hole_seeds):
    flap = _project_bone_flap(skull, flap_seeds, anchors=hole_seeds)
    vertices = np.asarray(flap)
    anchor_idx = np.linalg.norm(vertices - np.asarray(hole_seeds)[:, None], axis=2).argmin(axis=1)
    anchors = vertices[anchor_idx].tolist()
    flap = _refine_and_cap_rqm_contour(skull, flap, offset=0.5, anchors=anchors, vertex_limit=MAX_FLAP_VERTICES)
    _verify_bony_eac(flap)
    burr_holes = _snap_burr_holes_to_rim(skull, flap, hole_seeds, lock_vertices=True)
    return flap, burr_holes


def _build_left_rqm(variant, controls, base_fields, left_skin, left_skull, auricles, ear_band_left,
                    left_hairline_work, left_sinuses):
    incision_seeds = [list(pt) for pt in controls["pointsRas"]]
    for idx, dy in LEFT_RQM_Y_OFFSETS[variant].items():
        incision_seeds[idx][1] += dy
    primary_work = _project_incision(left_skin, incision_seeds, smoothing_passes=LEFT_RQM_SMOOTHING_PASSES[variant])
    pedicle_work = _project_incision(left_skin, controls["pedicleRas"], endpoint=primary_work[0])
    pedicle_work[0] = primary_work[-1]
    turn = _max_turn(primary_work)
    if turn > TURN_LIMITS[variant]:
        raise ValueError(f"{variant}-left: turn {turn:.2f}° exceeds {TURN_LIMITS[variant]:g}°")

    flap_seeds_orig = controls.get("boneFlapRas", base_fields["boneFlapRas"])
    hole_seeds_orig = controls.get("burrHolesRas", base_fields["burrHolesRas"])
    anchor_indices = {flap_seeds_orig.index(h) for h in hole_seeds_orig}
    flap_seeds = []
    for idx, pt in enumerate(flap_seeds_orig):
        x, y, z = pt
        if variant == "trauma-extended-rqm" and idx not in anchor_indices:
            x = x + 2.0 * float(np.exp(-((y - 39.0) / 6.0) ** 2 - ((z + 40.0) / 7.0) ** 2))
        flap_seeds.append([x, y, z])
    flap_zero = _project(left_skull, flap_seeds, 0.0)
    hole_zero = [flap_zero[flap_seeds_orig.index(h)] for h in hole_seeds_orig]
    flap_work, holes_work = _project_rqm_flap_and_holes(left_skull, flap_zero, hole_zero)

    drill_seeds_orig = controls.get("boneDrillingRas", base_fields["boneDrillingRas"])
    drill_zero = _project(left_skull, drill_seeds_orig, 0.0)
    drill_work = _project_bone_flap(left_skull, drill_zero, offset=.55, sampling=(16, 28), vertex_limit=32)
    drill_work = _refine_and_cap_rqm_contour(left_skull, drill_work, offset=.55, vertex_limit=32)
    _verify_bony_eac(drill_work)
    entry_work = _project(left_skull, base_fields["defaultEntryRas"], .5)

    primary_left = (np.asarray(primary_work) * [-1., 1., 1.]).round(6).tolist()
    pedicle_left = (np.asarray(pedicle_work) * [-1., 1., 1.]).round(6).tolist()
    flap_left = (np.asarray(flap_work) * [-1., 1., 1.]).round(6).tolist()
    holes_left = (np.asarray(holes_work) * [-1., 1., 1.]).round(6).tolist()
    drill_left = (np.asarray(drill_work) * [-1., 1., 1.]).round(6).tolist()
    entry_left = (np.asarray(entry_work) * [-1., 1., 1.]).round(6).tolist()

    _verify_keyhole_angle(primary_work, holes_work[0], KEYHOLE_MINIMUMS[variant])
    _verify_ear_clearance(auricles, "trauma-hemispheric-flap", f"{variant}-left", primary_left)
    _verify_pitanguy_and_preauricular("trauma-hemispheric-flap", variant, primary_work)
    _verify_flap_incision("trauma-hemispheric-flap", variant, "question-mark", primary_work, flap_work, {
        "override": variant == "trauma-extended-rqm",
        "burr_holes": holes_work,
        "pedicle": pedicle_work,
        "drilling": drill_work,
        "hairline": left_hairline_work,
        "earBand": ear_band_left,
    })
    closed_rim = np.array([*flap_left, flap_left[0]])
    arc = _arc_lengths(closed_rim)
    samples = _resample(closed_rim, arc, np.linspace(0., arc[-1], int(np.ceil(arc[-1] / .25)) + 1))
    _verify_sinus_clearance(
        left_sinuses, f"{variant}-left", np.vstack((samples, flap_left, holes_left)),
        threshold=12. if variant == "trauma-rqm" else 10., subject="left flap rim and burr holes",
    )
    return {
        "pointsRas": primary_left,
        "boneFlapRas": flap_left,
        "burrHolesRas": holes_left,
        "boneDrillingRas": drill_left,
        "defaultEntryRas": entry_left,
    }


def _replace_approaches(source, seeds, skin, skull, auricles, hairline, keyhole_seed):
    marker = "const approaches:"
    prefix, body = source.split(marker, 1)
    entries = APPROACH.split(body)
    newline = "\r\n" if "\r\n" in source else "\n"
    seen = set()
    minimum_clearance = np.inf
    turns = {}
    flap_counts = {}
    charts = []
    keyhole = np.asarray(_project(skull, keyhole_seed, .5))
    sinuses = _posterior_sinuses(left=False)
    left_sinuses = _posterior_sinuses(left=True)
    left_skin = _reflect_mesh_x(skin)
    left_skull = _reflect_mesh_x(skull)
    ear_band_right = _auricular_root_band(skin, auricles, side_sign=1)
    ear_band_left = _auricular_root_band(skin, auricles, side_sign=-1)
    left_hairline_work = (np.asarray(hairline) * [-1., 1., 1.]).tolist()
    for i in range(1, len(entries), 2):
        identifier = entries[i]
        fields = seeds[identifier]
        required = BONE_FIELDS | {"incisionVariants"}
        if identifier in seen or not required <= fields.keys() <= required | DRILLING_FIELDS:
            raise ValueError(f"Unexpected approach overlay fields for {identifier}")
        try:
            if identifier == "trauma-hemispheric-flap":
                flap, burr_holes = _project_rqm_flap_and_holes(skull, fields["boneFlapRas"], fields["burrHolesRas"])
                bone = {"boneFlapRas": flap, "burrHolesRas": burr_holes}
                base_drilling, base_label = _project_drilling(skull, fields)
                base_drilling = _refine_and_cap_rqm_contour(skull, base_drilling, offset=.55, vertex_limit=32)
            else:
                flap = _project_bone_flap(skull, fields["boneFlapRas"], anchors=fields["burrHolesRas"])
                if not flap and fields["burrHolesRas"]:
                    raise ValueError("Burr holes require a bone flap")
                bone = {
                    "boneFlapRas": flap,
                    "burrHolesRas": _snap_burr_holes_to_rim(skull, flap, fields["burrHolesRas"]) if flap else [],
                }
                _verify_bony_eac(bone["boneFlapRas"])
                base_drilling, base_label = _project_drilling(skull, fields)
        except ValueError as error:
            raise ValueError(f"{identifier}: {error}") from error
        flap_counts[identifier] = len(bone["boneFlapRas"])
        entry_mesh = _piriform_aperture() if identifier == "endoscopic-endonasal" else skull
        bone["defaultEntryRas"] = _project(entry_mesh, fields["defaultEntryRas"], .5)
        if identifier == "endoscopic-endonasal":
            x, y, z = bone["defaultEntryRas"]
            if abs(x) > 2.51 or not 87.49 <= y <= 106.51 or not -96.51 <= z <= -76.49:
                raise ValueError("Endonasal entry must lie at the piriform aperture")
        variants = VARIANT.split(LEFT_OVERRIDE.sub("", OVERRIDE.sub("", entries[i + 1])))
        def render_bone(points, indent):
            return _format_points(points, newline, indent) if len(points) > 3 else json.dumps(points)

        # Approach-level fields follow the variants. Generated override blocks
        # are stripped first so their fields never enter this replacement pass.
        def render_drilling(points, label, indent):
            if not points:
                return ""
            zh, en = (json.dumps(label[key], ensure_ascii=False) for key in ("zh", "en"))
            return (f"{indent}boneDrillingRas: {_format_points(points, newline, indent)},{newline}"
                    f"{indent}boneDrillingLabel: {{ zh: {zh}, en: {en} }},{newline}")

        tail = _replace_fields(DRILLING.sub("", variants[-1]), bone, BONE_FIELDS, render_bone)
        variants[-1] = re.sub(r"(?m)^      (?=sizeDescription:)",
                              lambda _: render_drilling(base_drilling, base_label, " " * 6) + " " * 6,
                              tail, count=1)
        variant_ids = variants[1::2]
        variant_seeds = fields["incisionVariants"]
        if len(variant_ids) != len(variant_seeds) or set(variant_ids) != variant_seeds.keys():
            raise ValueError(f"Incision variants differ from saved seeds for {identifier}")
        projected = [variants[0]]
        for variant, content in zip(variant_ids, variants[2::2]):
            try:
                controls = variant_seeds[variant]
                allowed = DRILLING_FIELDS | {
                    "pointsRas", "pedicleRas", "boneFlapRas", "burrHolesRas", "sizeDescription",
                }
                if not controls.keys() <= allowed or "pointsRas" not in controls:
                    raise ValueError("Unexpected incision variant seed fields")
                if variant == "trauma-extended-rqm" and not (
                    DRILLING_FIELDS | {"boneFlapRas", "burrHolesRas", "sizeDescription"}
                ) <= controls.keys():
                    raise ValueError("Extended RQM requires a complete dedicated craniotomy")
                shape = re.search(r"(?m)^        shape: '([^']+)',", content)[1]
                smoothing = INCISION_SMOOTHING_PASSES.get(variant, 1)
                primary = _project_incision(skin, controls["pointsRas"], smoothing_passes=smoothing)
                pedicle = []
                if "pedicleRas" in controls:
                    base = controls["pedicleRas"]
                    if (variant not in PEDICLE_VARIANTS or len(base) < 3
                            or base[0] != controls["pointsRas"][-1]
                            or base[-1] != controls["pointsRas"][0]):
                        raise ValueError("Pedicle controls must join the final incision control to its start")
                    pedicle = _project_incision(skin, base, endpoint=primary[0])
                    pedicle[0] = primary[-1]
                turn = _max_turn(primary)
                limit = TURN_LIMITS.get(variant, 16.)
                if turn > limit:
                    raise ValueError(f"Adjacent incision turn {turn:.2f}° exceeds {limit:g}°")
                turns[variant] = turn
                content = _replace_fields(content, {"pointsRas": primary}, {"pointsRas"},
                                          lambda points, indent: _format_points(points, newline, indent))
                flap = bone["boneFlapRas"]
                burr_holes = bone["burrHolesRas"]
                drilling, drilling_label = base_drilling, base_label
                override = bool(controls.keys() & ({"boneFlapRas", "burrHolesRas"} | DRILLING_FIELDS))
                if override:
                    hole_seeds = controls.get("burrHolesRas", fields["burrHolesRas"])
                    if variant in RQM_VARIANTS:
                        flap, burr_holes = _project_rqm_flap_and_holes(skull, controls["boneFlapRas"], hole_seeds)
                        drilling, drilling_label = _project_drilling(skull, controls)
                        drilling = _refine_and_cap_rqm_contour(skull, drilling, offset=.55, vertex_limit=32)
                    else:
                        if "boneFlapRas" in controls:
                            flap = _project_bone_flap(skull, controls["boneFlapRas"], anchors=hole_seeds)
                            _verify_bony_eac(flap)
                        if controls.keys() & {"boneFlapRas", "burrHolesRas"}:
                            burr_holes = _snap_burr_holes_to_rim(skull, flap, hole_seeds)
                        if controls.keys() & DRILLING_FIELDS:
                            drilling, drilling_label = _project_drilling(skull, controls)
                    description = controls.get("sizeDescription", "").strip()
                    if not description:
                        raise ValueError("Override needs a sizeDescription")
                    indent = " " * 10
                    block = [newline, "        craniotomyOverride: {", newline,
                             f"{indent}boneFlapRas: {render_bone(flap, indent)},", newline,
                             f"{indent}burrHolesRas: {render_bone(burr_holes, indent)},", newline,
                             render_drilling(drilling, drilling_label, indent),
                             f"{indent}sizeDescription: {json.dumps(description, ensure_ascii=False)},", newline,
                             "        },"]
                    content = "".join(block) + content
                    flap_counts[variant] = len(flap)
                if variant in RQM_VARIANTS:
                    left_geo = _build_left_rqm(variant, controls, fields, left_skin, left_skull,
                                              auricles, ear_band_left, left_hairline_work, left_sinuses)
                    indent = " " * 10
                    left_block = [newline, "        leftSideGeometry: {", newline,
                                  f"{indent}pointsRas: {render_bone(left_geo['pointsRas'], indent)},", newline,
                                  f"{indent}boneFlapRas: {render_bone(left_geo['boneFlapRas'], indent)},", newline,
                                  f"{indent}burrHolesRas: {render_bone(left_geo['burrHolesRas'], indent)},", newline,
                                  f"{indent}boneDrillingRas: {render_bone(left_geo['boneDrillingRas'], indent)},", newline,
                                  f"{indent}defaultEntryRas: {json.dumps(left_geo['defaultEntryRas'])},", newline,
                                  "        },"]
                    if "craniotomyOverride: {" in content:
                        override_end = newline + "        },"
                        pos = content.index(override_end) + len(override_end)
                        content = content[:pos] + "".join(left_block) + content[pos:]
                    else:
                        content = "".join(left_block) + content
            except ValueError as error:
                raise ValueError(f"{identifier}/{variant}: {error}") from error
            keyhole_angles = None
            if variant in KEYHOLE_REPORTED:
                angle_origin = burr_holes[0] if variant in OZ_VARIANTS | RQM_VARIANTS else keyhole
                keyhole_angles = _verify_keyhole_angle(primary, angle_origin, KEYHOLE_MINIMUMS.get(variant))
            clearance = _verify_ear_clearance(auricles, identifier, variant, primary)
            minimum_clearance = min(minimum_clearance, clearance)
            _verify_pitanguy_and_preauricular(identifier, variant, primary)
            metrics = _verify_flap_incision(identifier, variant, shape, primary, flap,
                                            {"override": "boneFlapRas" in controls, "burr_holes": burr_holes,
                                             "pedicle": pedicle, "drilling": drilling,
                                             "hairline": hairline, "earBand": ear_band_right})
            metrics.update(ear=clearance, turn=turn)
            metrics["burrRimMax"] = (float(_closest_points_on_rim(flap, burr_holes)[1].max())
                                     if burr_holes else None)
            if identifier in SINUS_CLEARANCE_APPROACHES:
                metrics["sinusClearance"] = _verify_sinus_clearance(sinuses, variant, burr_holes)
            elif variant in RQM_VARIANTS:
                closed_rim = np.array([*flap, flap[0]])
                arc = _arc_lengths(closed_rim)
                samples = _resample(closed_rim, arc, np.linspace(0., arc[-1], int(np.ceil(arc[-1] / .25)) + 1))
                clearance = _verify_sinus_clearance(
                    sinuses, variant, np.vstack((samples, flap, burr_holes)),
                    threshold=12. if variant == "trauma-rqm" else 10., subject="flap rim and burr holes")
                metrics["sinusClearance"] = clearance
            if keyhole_angles is not None:
                metrics.update(keyholeAng=keyhole_angles[0], keyholeAngTangent=keyhole_angles[1])
            if variant == "pterional-mini":
                mini_length = metrics["length"]
            charts.append(ProjectedVariant(identifier, variant, primary, pedicle, flap, burr_holes,
                                           drilling, drilling_label, metrics))
            projected.extend((f"        id: '{variant}',", content))
        entries[i + 1] = "".join(projected)
        seen.add(identifier)
    if seen != seeds.keys():
        raise ValueError("The surgical approach list differs from the saved overlay seeds")
    updated = prefix + marker + entries[0] + "".join(f"    id: '{entries[i]}'," + entries[i + 1] for i in range(1, len(entries), 2))
    if {chart.variant_id for chart in charts} != VARIANT_CATEGORIES.keys():
        raise ValueError("The geometric categories must cover the full set of incision variants")
    rqm = {chart.variant_id: chart.metrics for chart in charts if chart.variant_id in RQM_VARIANTS}
    standard, extended = rqm["trauma-rqm"], rqm["trauma-extended-rqm"]
    if (extended["chartAP"] - standard["chartAP"] < 12.
            or extended["chartVertical"] - standard["chartVertical"] < 4.
            or standard["medialGap"] - extended["medialGap"] < 4.):
        raise ValueError("Extended RQM flap must gain at least 12 mm AP, 4 mm vertically and 4 mm medially")
    return updated, minimum_clearance, turns, flap_counts, mini_length, charts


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
    x, y, z = coordinates["nasion"]
    if abs(x) > 3.01 or y < 95.49 or abs(z + 32.) > 2.01:
        raise ValueError("Nasion must lie at the frontonasal junction")
    return LANDMARK.sub(lambda match: match[1] + json.dumps(coordinates[match[2]]), source)


def _replace_hairline(source, points):
    newline = "\r\n" if "\r\n" in source else "\n"
    export = "export const HAIRLINE_CONTOUR_RAS: RasPoint3D[] = " + _format_points(points, newline, "")
    if HAIRLINE.search(source):
        return HAIRLINE.sub(lambda _: export, source, count=1)
    return source.rstrip("\r\n") + 2 * newline + export + newline


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--check", action="store_true", help="verify saved coordinates without rewriting")
    action.add_argument("--write", action="store_false", dest="check", help="write projected coordinates (default)")
    options = parser.parse_args()
    seeds = json.loads(SEEDS.read_text(encoding="utf-8"))
    approaches = APPROACHES.read_bytes().decode("utf-8")
    catalog = CATALOG.read_bytes().decode("utf-8")
    skull, skin, auricles = _exterior_skull(), _skin(), _auricles()
    hairline = _project_hairline(skin, auricles, seeds["hairlineRas"])
    projected_approaches, minimum_clearance, turns, flap_counts, mini_length, charts = _replace_approaches(
        approaches, seeds["approaches"], skin, skull, auricles, hairline, seeds["landmarks"]["mccarty-keyhole"])
    updates = [
        (APPROACHES, approaches, projected_approaches),
        (CATALOG, catalog, _replace_hairline(_replace_landmarks(catalog, seeds["landmarks"], skull), hairline)),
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
    rim_distances = [chart.metrics["burrRimMax"] for chart in charts if chart.burr_holes]
    print(f"PASS {len(charts)}/{variant_count} variants. "
          f"Maximum burrRimMax across {len(rim_distances)} craniotomies: {max(rim_distances):.6f} mm.")
    print("Bone flap vertex counts: " + ", ".join(f"{key}={value}" for key, value in flap_counts.items()))
    for chart in charts:
        print(f"{chart.approach_id}/{chart.variant_id}  {format_metrics(chart.metrics)}")


if __name__ == "__main__":
    main()
