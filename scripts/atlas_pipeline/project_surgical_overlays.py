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
OVERRIDE = re.compile(r"(?m)^        craniotomyOverride: \{\r?\n[\s\S]*?^        \},\r?\n")
ATLAS_CENTER = np.array([0., -15., -5.])
PROJECTION_RADIUS = 88.
RQM_RETRACTION_LIMIT = 12.

# The geometric category is explicit because some named shapes share rules
# (e.g. the retroauricular short arc uses the linear fit). Enclosing routes
# use a straight chord or a skin-projected anatomical pedicle where specified.
VARIANT_CATEGORIES = {
    "pterional-standard": "enclosing",
    "pterional-mini": "linear",
    "lso-hernesniemi": "enclosing",
    "lso-short-frontotemporal": "enclosing",
    "mlso-extended-hairline": "enclosing",
    "mlso-eyebrow-lateral": "eyebrow",
    "oz-frontotemporal": "enclosing",
    "oz-hemicoronal": "enclosing",
    "subfrontal-unilateral": "enclosing",
    "subfrontal-eyebrow": "eyebrow",
    "subfrontal-bicoronal": "bicoronal",
    "aih-coronal": "enclosing",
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
    "trauma-kempe": "kempe",
}
PEDICLE_VARIANTS = {
    "trauma-rqm", "oz-frontotemporal", "oz-hemicoronal", "subtemporal-qmark",
    "kawase-qmark", "mod-subtemporal-ext-qmark", "pterional-standard",
    "insular-frontotemporal", "insular-posterior-qmark", "lso-hernesniemi",
    "lso-short-frontotemporal", "mlso-extended-hairline", "subfrontal-unilateral",
}
KEYHOLE_REQUIRED = {
    "pterional-standard", "oz-frontotemporal", "oz-hemicoronal", "insular-frontotemporal",
    "insular-posterior-qmark", "trauma-rqm",
}
KEYHOLE_REPORTED = KEYHOLE_REQUIRED | {"lso-hernesniemi", "lso-short-frontotemporal", "mlso-extended-hairline"}
TIGHT_ARCS = {
    "aih-horseshoe", "insular-posterior-qmark", "subtemporal-horseshoe",
    "subtemporal-qmark", "mod-subtemporal-ext-qmark", "kawase-qmark",
    "kawase-horseshoe", "retrosigmoid-c", "suboccipital-paramedian-u",
    "far-lateral-hockey", "far-lateral-horseshoe", "trauma-rqm",
}
REQUIRED_OVERRIDES = {
    "pterional-mini", "mlso-eyebrow-lateral", "subfrontal-eyebrow",
    "subfrontal-bicoronal", "insular-posterior-qmark", "subtemporal-linear",
}
# Index refers to the order of the authored incision points.
BLOCKED_LINEAR_ENDS = {"subtemporal-linear": 0, "suboccipital-midline": 1}


@dataclass
class ProjectedVariant:
    approach_id: str
    variant_id: str
    incision: list
    secondary: list
    pedicle: list
    flap: list
    burr_holes: list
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


def _at_zygomatic_foot(point):
    x, y, z = point
    return abs(x) >= 75. and 10. <= y <= 22. and -70. <= z <= -50.


def rqm_retraction_spans(incision, planar_arc):
    """Clip the incision to the RAS retraction zone and return planar arc spans."""
    spans = []
    for i, (start, end) in enumerate(zip(incision[:-1], incision[1:])):
        lo, hi = 0., 1.
        for axis, bound, direction in ((1, -40., 1.), (1, 8., -1.), (2, 0., -1.)):
            origin = direction * (start[axis] - bound)
            delta = direction * (end[axis] - start[axis])
            if delta > 0:
                lo = max(lo, -origin / delta)
            elif delta < 0:
                hi = min(hi, -origin / delta)
            elif origin < 0 or (axis == 2 and origin == 0):
                hi = 0.
        if lo < hi:
            span = np.interp([lo, hi], [0., 1.], planar_arc[i:i + 2])
            if spans and spans[-1][1] == span[0] and start[2] < 0:
                spans[-1][1] = span[1]
            else:
                spans.append(span)
    return spans


def _rqm_retraction_depth(outside, zone_paths):
    """Find the downward chart distance needed to cover the exterior flap area."""
    if outside.is_empty:
        return 0.
    segments = [(a, b) for path in zone_paths for a, b in zip(path.coords[:-1], path.coords[1:])
                if a[0] != b[0]]

    def covered(depth):
        lowered = unary_union([Polygon([a, b, (b[0], b[1] - depth), (a[0], a[1] - depth)])
                               for a, b in segments])
        # The independently clipped paths and the polygon difference can
        # compute the same boundary point with different floating-point rounding.
        return lowered.buffer(1e-8).covers(outside)

    if not covered(RQM_RETRACTION_LIMIT):
        raise ValueError(f"RQM outside flap must fit below the retraction zone within {RQM_RETRACTION_LIMIT:g} mm")
    lo, hi = 0., RQM_RETRACTION_LIMIT
    while hi - lo > .0001:
        mid = (lo + hi) / 2
        if covered(mid):
            hi = mid
        else:
            lo = mid
    return hi


def _verify_bony_eac(flap):
    if len(flap):
        x, y, z = np.asarray(flap).T
        overlap = (np.abs(x) > 65.) & (y >= -24.) & (y <= 2.) & (z >= -96.) & (z <= -51.)
        if overlap.any():
            raise ValueError(f"{overlap.sum()} bone flap vertices enter the bony EAC zone")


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


def _verify_flap_incision(approach_id, variant_id, shape, incision, flap, extra):
    """Validate the finished (surface-projected) geometry in atlas millimeters."""
    def require(condition, detail):
        if not condition:
            raise ValueError(f"{approach_id}/{variant_id}: {detail}")

    require(variant_id in VARIANT_CATEGORIES, "missing geometric category")
    category = VARIANT_CATEGORIES[variant_id]
    require(category == "kempe" or not extra.get("secondary"), "unexpected secondary skin incision")
    pedicle = extra.get("pedicle", [])
    require(not len(pedicle) or (category == "enclosing" and variant_id in PEDICLE_VARIANTS),
            "unexpected anatomical pedicle")
    if variant_id == "pterional-mini" and shape == "curvilinear":
        category = "enclosing"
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
    normal, axes = _azimuthal_frame(flap)
    flap_xy = _azimuthal(flap, normal, axes)
    incision_xy = _azimuthal(incision, normal, axes)
    window = Polygon(flap_xy)
    line = LineString(incision_xy)
    require(window.is_valid and window.area > 0, "flap outline is invalid in azimuthal projection")
    require(line.is_simple and line.length > 0, "incision outline is invalid in azimuthal projection")
    # Counting intersecting flap edges detects tangencies and overlaps too.
    edges = shapely.linestrings(np.stack((flap_xy, np.roll(flap_xy, -1, axis=0)), axis=1))
    metrics["crossings"] = int(shapely.intersects(edges, line).sum())
    metrics["minGap"] = line.distance(window)

    if category == "enclosing":
        is_rqm = variant_id == "trauma-rqm"
        require(not is_rqm or len(pedicle) >= 3, "RQM requires an anatomical pedicle")
        boundary = incision_xy
        if len(pedicle):
            require(len(pedicle) >= 3 and np.array_equal(pedicle[0], incision[-1])
                    and np.array_equal(pedicle[-1], incision[0]),
                    "anatomical pedicle must join the incision end back to its start")
            boundary = np.r_[incision_xy, _azimuthal(pedicle, normal, axes)[1:-1]]
            metrics["closure"] = "anatomical"
        region = Polygon(boundary)
        require(region.is_valid and region.area > 0, "incision and pedicle do not form a simple region")
        metrics["insideFraction"] = float(shapely.covers(region, shapely.points(flap_xy)).mean())
        middle = shapely.line_interpolate_point(line, np.linspace(.15, .85, 141), normalized=True)
        metrics["p75"] = float(np.percentile(shapely.distance(middle, window), 75))
        has_start_foot = _at_zygomatic_foot(incision[0])
        has_end_foot = _at_zygomatic_foot(incision[-1])
        if is_rqm:
            require(has_start_foot, "RQM must start at the zygomatic foot")
            planar_arc = _arc_lengths(incision_xy)
            ras_arc = _arc_lengths(incision)
            foot_end = np.interp(.1 * ras_arc[-1], ras_arc, planar_arc)
            spans = rqm_retraction_spans(incision, planar_arc)
            require(spans, "RQM must include an over-ear retraction segment")
            zone_paths = [substring(line, lo, hi) for lo, hi in spans]
            metrics["retractionAllowance"] = _rqm_retraction_depth(window.difference(region), zone_paths)
            # Measure strict gaps on the actual line pieces on each side of the zone.
            starts = [0., *(hi for _, hi in spans)]
            ends = [*(lo for lo, _ in spans), planar_arc[-1]]
            for key, lo, hi, minimum in (("footGap", 0., foot_end, 6.),
                                         ("bodyGap", foot_end, planar_arc[-1], 10.)):
                gaps = [substring(line, max(start, lo), min(end, hi)).distance(window)
                        for start, end in zip(starts, ends) if max(start, lo) <= min(end, hi)]
                require(gaps and min(gaps) >= minimum,
                        f"RQM protected {key} {min(gaps, default=0.):.2f} mm < {minimum:g} mm")
                metrics[key] = min(gaps)
        else:
            require(metrics["insideFraction"] == 1. and region.covers(window),
                    f"flap outside pedicle region (insideFraction={metrics['insideFraction']:.3f})")
            require(metrics["crossings"] == 0, f"{metrics['crossings']} flap edges intersect the incision")
        # Split at 10% of the RAS incision length next to a zygomatic foot.
        # Map the split onto the same projected polyline used for distances.
        if not is_rqm and (has_start_foot or has_end_foot):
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
        elif not is_rqm:
            require(metrics["minGap"] >= 10., f"flap gap {metrics['minGap']:.2f} mm < 10 mm")
        require(variant_id not in TIGHT_ARCS or metrics["p75"] <= 35.,
                f"middle-70% clearance p75 {metrics['p75']:.2f} mm > 35 mm")
        if is_rqm:
            chart_ap, chart_vertical = np.ptp(flap @ _view_axes(orthographic_normal(flap)).T, axis=0)
            require(flap[:, 0].min() >= 20., "RQM medial edge must remain ≥20 mm from the midline")
            ap, height = incision[:, 1:].T
            outer_arc = (ap < -60.) | (height >= 50.)
            arc_gaps = shapely.distance(shapely.points(incision_xy[outer_arc]), window)
            require(len(arc_gaps) > 0, "RQM incision must have a superior and posterior arc")
            require(arc_gaps.min() >= 12. and arc_gaps.max() <= 25.,
                    f"RQM superior/posterior arc gap {arc_gaps.min():.2f} to {arc_gaps.max():.2f} mm")
            limb = LineString(incision[:, 1:])
            at_tragus_height = shapely.get_coordinates(limb.intersection(LineString([(-160., -54.), (150., -54.)])))
            require(len(at_tragus_height) > 0, "RQM posterior limb must reach tragus height")
            posterior_helix_gap = -36.4 - at_tragus_height[:, 0].min()
            require(30. <= posterior_helix_gap <= 45.,
                    f"RQM posterior limb {posterior_helix_gap:.2f} mm behind the helix at tragus height")
            metrics.update(chartAP=chart_ap, chartVertical=chart_vertical, medialGap=flap[:, 0].min(),
                           arcGapMin=arc_gaps.min(), arcGapMax=arc_gaps.max(), posteriorHelixGap=posterior_helix_gap)
            floor_min, floor_max = _middle_fossa_floor(flap, anterior_band=(8., 30.))
            metrics.update(floorMin=floor_min, floorMax=floor_max)
            require(chart_ap >= 185. and chart_vertical >= 142.,
                    f"RQM needs an orthographic AP × vertical extent of at least 185 × 142 mm\n"
                    f"{format_metrics(metrics)}")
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
        width = np.abs(across_flap).max()
        metrics.update(offset=offset, extStart=extensions[0], extEnd=extensions[1], halfWidth=width)
        require(offset <= 8., f"linear centroid offset {offset:.2f} mm > 8 mm")
        require(line.crosses(window), "linear incision does not cross the flap interior")
        for end, extension in enumerate(extensions):
            minimum = 5. if BLOCKED_LINEAR_ENDS.get(variant_id) == end else 10.
            require(extension >= minimum, f"linear extension at end {end + 1}: {extension:.2f} mm < {minimum:g} mm")
        maximum = 32. if variant_id == "suboccipital-midline" else 30.
        require(width <= maximum, f"linear half-width {width:.2f} mm > {maximum:g} mm")
    elif category == "eyebrow":
        order = np.argsort(incision_xy[:, 0])
        brow_height = np.interp(flap_xy[:, 0], incision_xy[order, 0], incision_xy[order, 1])
        height = np.ptp(flap_xy[:, 1])
        require(np.all(flap_xy[:, 1] > brow_height) and metrics["crossings"] == 0,
                "keyhole flap must be entirely cranial to the eyebrow incision")
        require(3. <= metrics["minGap"] <= 12., f"eyebrow gap {metrics['minGap']:.2f} mm outside 3–12 mm")
        require(flap_xy[:, 0].min() >= incision_xy[:, 0].min() - 5.
                and flap_xy[:, 0].max() <= incision_xy[:, 0].max() + 5., "keyhole exceeds eyebrow span ±5 mm")
        require(18. <= height <= 28., f"keyhole height {height:.2f} mm outside 18–28 mm")
        require(-28. <= flap[:, 2].min() <= -20., "keyhole inferior edge must be at the supraorbital rim")
        require(flap[:, 0].min() >= 26., "keyhole medial edge must be lateral to the supraorbital notch")
        metrics["height"] = height
    elif category == "kempe":
        secondary = np.asarray(extra.get("secondary", []))
        require(len(secondary) >= 2 and np.any(np.all(incision[1:-1] == secondary[-1], axis=1)),
                "coronal limb must meet the sagittal limb at an exact interior vertex")
        medial_gap = flap[:, 0].min() - incision[:, 0].max()
        posterior, anterior = flap[:, 1].min(), flap[:, 1].max()
        ap_ext = [posterior - incision[:, 1].min(), incision[:, 1].max() - anterior]
        require(medial_gap >= 18. and metrics["crossings"] == 0, f"Kempe medial clearance {medial_gap:.2f} mm < 18 mm")
        require(min(ap_ext) >= 15., f"Kempe sagittal AP extensions {ap_ext} must each be ≥ 15 mm")
        middle = np.linspace(posterior, anterior, 4)[1:3]
        coronal = LineString(_azimuthal(secondary, normal, axes))
        # Intersect the middle-third band on the actual flap surface, using
        # the overlapping coronal segment and its interpolated RAS AP range.
        overlap = False
        for ras_a, ras_b, xy_a, xy_b in zip(secondary[:-1], secondary[1:], coronal.coords[:-1], coronal.coords[1:]):
            segment = LineString([xy_a, xy_b])
            for part in shapely.get_parts(segment.intersection(window)):
                points = shapely.points(shapely.get_coordinates(part))
                if len(points):
                    fractions = shapely.line_locate_point(segment, points, normalized=True)
                    ap = ras_a[1] + fractions * (ras_b[1] - ras_a[1])
                    overlap |= ap.min() <= middle[1] and ap.max() >= middle[0]
        require(overlap, "Kempe coronal limb must pass over the middle AP third of the flap")
        metrics.update(medialGap=medial_gap, apPost=ap_ext[0], apAnt=ap_ext[1])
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
    if variant_id == "trauma-kempe":
        # Measure the low floor anterior to the raised auricle contour.
        floor_min, floor_max = _middle_fossa_floor(flap, anterior_band=(12., 30.))
        require(-50. <= floor_min <= floor_max <= -46.,
                f"inferior edge Z {floor_min:.2f} to {floor_max:.2f} mm must follow the middle fossa floor")
        metrics.update(floorMin=floor_min, floorMax=floor_max)
    return metrics


def format_metrics(metrics):
    def format_value(value):
        if value is None:
            return "n/a"
        return f"{value:.3f}" if isinstance(value, float) else str(value)

    return "  ".join(f"{name}={format_value(value)}" for name, value in metrics.items())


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


def _replace_approaches(source, seeds, skin, skull, auricles, keyhole_seed):
    entries = APPROACH.split(source)
    newline = "\r\n" if "\r\n" in source else "\n"
    seen = set()
    minimum_clearance = np.inf
    turns = {}
    flap_counts = {}
    charts = []
    keyhole = np.asarray(_project(skull, keyhole_seed, .5))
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
            _verify_bony_eac(bone["boneFlapRas"])
        except ValueError as error:
            raise ValueError(f"{identifier}: {error}") from error
        flap_counts[identifier] = len(bone["boneFlapRas"])
        entry_mesh = _piriform_aperture() if identifier == "endoscopic-endonasal" else skull
        bone["defaultEntryRas"] = _project(entry_mesh, fields["defaultEntryRas"], .5)
        if identifier == "endoscopic-endonasal":
            x, y, z = bone["defaultEntryRas"]
            if abs(x) > 2.51 or not 87.49 <= y <= 106.51 or not -96.51 <= z <= -76.49:
                raise ValueError("Endonasal entry must lie at the piriform aperture")
        variants = VARIANT.split(OVERRIDE.sub("", entries[i + 1]))
        def render_bone(points, indent):
            return _format_points(points, newline, indent) if len(points) > 3 else json.dumps(points)

        # Approach-level fields follow the variants. Generated override blocks
        # are stripped first so their fields never enter this replacement pass.
        tail = _replace_fields(variants[-1], bone, BONE_FIELDS, render_bone)
        variants[-1] = tail
        variant_ids = variants[1::2]
        variant_seeds = fields["incisionVariants"]
        if len(variant_ids) != len(variant_seeds) or set(variant_ids) != variant_seeds.keys():
            raise ValueError(f"Incision variants differ from saved seeds for {identifier}")
        projected = [variants[0]]
        for variant, content in zip(variant_ids, variants[2::2]):
            try:
                controls = variant_seeds[variant]
                shape = re.search(r"(?m)^        shape: '([^']+)',", content)[1]
                junction_index = None
                if variant == "trauma-kempe":
                    t_end = controls["secondaryPointsRas"][-1]
                    internal_controls = controls["pointsRas"][1:-1]
                    if t_end not in internal_controls:
                        raise ValueError("The authored Kempe T-bar must meet an interior primary control")
                    junction_index = internal_controls.index(t_end) + 1
                primary, junction = _project_incision(skin, controls["pointsRas"], junction_index)
                keyhole_angles = None
                if variant in KEYHOLE_REPORTED:
                    minimum = 120. if variant in KEYHOLE_REQUIRED else None
                    keyhole_angles = _verify_keyhole_angle(primary, keyhole, minimum)
                pedicle = []
                if "pedicleRas" in controls:
                    base = controls["pedicleRas"]
                    if (variant not in PEDICLE_VARIANTS or len(base) < 3
                            or base[0] != controls["pointsRas"][-1] or base[-1] != controls["pointsRas"][0]):
                        raise ValueError("Pedicle controls must join the final incision control to the first")
                    pedicle, _ = _project_incision(skin, base, endpoint=primary[0])
                    pedicle[0] = primary[-1]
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
                    if not 50. <= mini_length <= 70.:
                        raise ValueError(f"{mini_length:.3f} mm projected length, requires 50 to 70 mm")
                turn = max(_max_turn(points) for points in incisions.values())
                if turn >= 90.:
                    raise ValueError(f"{turn:.1f} degree adjacent turn forms a kink")
                turns[variant] = turn
                content = _replace_fields(content, incisions, INCISION_FIELDS,
                                          lambda points, indent: _format_points(points, newline, indent))
                flap = bone["boneFlapRas"]
                burr_holes = bone["burrHolesRas"]
                override = bool(controls.keys() & {"boneFlapRas", "burrHolesRas"})
                if override:
                    if "boneFlapRas" in controls:
                        flap = _project_bone_flap(skull, controls["boneFlapRas"])
                        _verify_bony_eac(flap)
                    if "burrHolesRas" in controls:
                        burr_holes = _project(skull, controls["burrHolesRas"], .5)
                    description = controls.get("sizeDescription", "").strip()
                    if not description:
                        raise ValueError("Override needs a sizeDescription")
                    indent = " " * 10
                    block = [newline, "        craniotomyOverride: {", newline,
                             f"{indent}boneFlapRas: {render_bone(flap, indent)},", newline,
                             f"{indent}burrHolesRas: {render_bone(burr_holes, indent)},", newline,
                             f"{indent}sizeDescription: {json.dumps(description, ensure_ascii=False)},", newline,
                             "        },"]
                    content = "".join(block) + content
                    flap_counts[variant] = len(flap)
            except ValueError as error:
                raise ValueError(f"{identifier}/{variant}: {error}") from error
            clearance = _verify_ear_clearance(auricles, identifier, variant,
                                              [point for points in incisions.values() for point in points])
            minimum_clearance = min(minimum_clearance, clearance)
            secondary = incisions.get("secondaryPointsRas", [])
            metrics = _verify_flap_incision(identifier, variant, shape, primary, flap,
                                            {"secondary": secondary, "override": "boneFlapRas" in controls,
                                             "burr_holes": burr_holes, "pedicle": pedicle})
            metrics.update(override=override, ear=clearance, turn=turn)
            if keyhole_angles is not None:
                metrics.update(keyholeAng=keyhole_angles[0], keyholeAngTangent=keyhole_angles[1])
            charts.append(ProjectedVariant(identifier, variant, primary, secondary, pedicle, flap, burr_holes, metrics))
            projected.extend((f"        id: '{variant}',", content))
        entries[i + 1] = "".join(projected)
        seen.add(identifier)
    if seen != seeds.keys():
        raise ValueError("The surgical approach list differs from the saved overlay seeds")
    updated = entries[0] + "".join(f"    id: '{entries[i]}'," + entries[i + 1] for i in range(1, len(entries), 2))
    if {chart.variant_id for chart in charts} != VARIANT_CATEGORIES.keys():
        raise ValueError("The geometric categories must cover the full set of incision variants")
    return updated, minimum_clearance, turns, flap_counts, mini_length, kempe_junction, charts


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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify saved coordinates without rewriting")
    options = parser.parse_args()
    seeds = json.loads(SEEDS.read_text(encoding="utf-8"))
    approaches = APPROACHES.read_bytes().decode("utf-8")
    catalog = CATALOG.read_bytes().decode("utf-8")
    skull, skin, auricles = _exterior_skull(), _skin(), _auricles()
    projected_approaches, minimum_clearance, turns, flap_counts, mini_length, kempe_junction, charts = _replace_approaches(
        approaches, seeds["approaches"], skin, skull, auricles, seeds["landmarks"]["mccarty-keyhole"])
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
    for chart in charts:
        print(f"{chart.approach_id}/{chart.variant_id}  {format_metrics(chart.metrics)}")


if __name__ == "__main__":
    main()
