"""Render orthographic planning charts from the validated RAS overlays."""

import json
import re

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle
from matplotlib.ticker import NullLocator
from mpl_toolkits.axes_grid1.anchored_artists import AnchoredSizeBar
import numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import LineString, box
from shapely.ops import substring
from skimage.measure import find_contours

from project_surgical_overlays import (
    APPROACH, APPROACHES, ATLAS, ATLAS_CENTER, CATALOG, HAIRLINE, LANDMARK, ROOT, SEEDS, VARIANT,
    ENCLOSING_TEMPORAL_VARIANTS, RQM_VARIANTS, _auricles, _auricular_root_band, _exterior_skull,
    _project_hairline, _replace_approaches, _skin, _view_axes, orthographic_normal,
)
from geometry import load_ras_meshes

OUTPUT = ROOT / "docs" / "overlay_charts"
PAPER = "#fcfbf8"
INCISION = "#7B4BC9"
BRASS = "#C9A46A"
POSTERIOR = {"retrosigmoid", "midline-suboccipital", "far-lateral", "supracerebellar-infratentorial"}
SILHOUETTES = [
    ("skin", (.96, .935, .91), "#cdbfb3"),
    ("skull", (.944, .925, .879), "#ad9f89"),
    ("auricles", None, "#a18379"),
]
LANDMARK_LABELS = {
    "pterion": "Pterion", "mccarty-keyhole": "McCarty keyhole", "asterion": "Asterion",
    "inion": "Inion", "nasion": "Nasion", "ts-junction": "TS–SS junction", "mastoid-tip": "Mastoid tip",
    "zygomatic-root": "Zygomatic root", "supraorbital-notch": "Supraorbital notch", "bregma": "Bregma",
}
LANDMARK_GROUPS = {
    "frontal": ("supraorbital-notch", "mccarty-keyhole", "nasion"),
    "lateral": ("pterion", "mccarty-keyhole", "zygomatic-root"),
    "posterior": ("asterion", "ts-junction", "inion", "mastoid-tip", "opisthion", "c2"),
    "superior": ("bregma",),
    "nasal": ("nasion", "piriform"),
}


def mesh_silhouette(ax, triangles, axes, limits, fill, outline, outline_alpha=1.):
    """Rasterize the visible projection of the triangles, including concavities."""
    low, high = limits
    span = high - low
    resolution = np.ceil(800 * span / span.max()).astype(int)
    xy = (triangles @ axes.T - low) * resolution / span
    visible = ((xy.max(axis=1) >= 0) & (xy.min(axis=1) <= resolution)).all(axis=1)
    mask = Image.new("L", tuple(resolution))
    pen = ImageDraw.Draw(mask)
    for triangle in xy[visible].round().astype(int):
        pen.polygon([tuple(point) for point in triangle], fill=255)
    raster = np.asarray(mask)
    if fill:
        ax.imshow(np.dstack((np.tile(fill, (*raster.shape, 1)), raster / 255)),
                  origin="lower", extent=(low[0], high[0], low[1], high[1]), interpolation="nearest", zorder=1)
    for contour in find_contours(raster, 128):
        path = (contour[:, ::-1] + .5) * span / resolution + low
        if len(path) > 6:
            ax.plot(*path.T, color=outline, lw=.75, alpha=outline_alpha, zorder=2)


def label_landmarks(ax, points, axes, limits, normal, burr_holes=(), preferred_offsets=None):
    low, high = limits
    span = high - low
    holes = np.asarray(burr_holes).reshape(-1, 3) @ axes.T
    occupied = [(x - .015, y - .015, x + .015, y + .015) for x, y in (holes - low) / span]
    for label, ras in points:
        if (ras - ATLAS_CENTER) @ normal < 0:
            continue
        xy = ras @ axes.T
        if np.any(xy < low + .025 * span) or np.any(xy > high - .025 * span):
            continue
        ax.scatter(*xy, s=14, color="#314957", edgecolors=PAPER, linewidth=.5, zorder=7)
        label_width = min(.42, .014 * len(label))
        fraction = (xy - low) / span
        offsets = [(9, 9), (9, -16), (-9, 9), (-9, -16), (13, 23), (-13, -28), (13, 38)]
        if preferred_offsets and label in preferred_offsets:
            offsets.insert(0, preferred_offsets[label])
        for dx, dy in offsets:
            anchor = fraction + np.array([dx / 410, dy / 385])
            left = anchor[0] if dx > 0 else anchor[0] - label_width
            box = (left, anchor[1], left + label_width, anchor[1] + .037)
            if box[0] < .02 or box[2] > .98 or box[1] < .04 or box[3] > .97:
                continue
            if not any(box[0] < b[2] and box[2] > b[0] and box[1] < b[3] and box[3] > b[1] for b in occupied):
                occupied.append(box)
                ax.annotate(label, xy, xytext=(dx, dy), textcoords="offset points",
                            ha="left" if dx > 0 else "right", va="bottom", fontsize=8.5, color="#314957",
                            arrowprops=dict(arrowstyle="-", color="#617582", lw=.65, shrinkA=2, shrinkB=2),
                            bbox=dict(facecolor=PAPER, edgecolor="none", alpha=.92, pad=1.0), zorder=8)
                break


def metric_text(metrics, keys):
    names = {"insideFraction": "inside", "minGap": "gap", "p75": "p75", "offset": "offset",
             "extStart": "start ext.", "extEnd": "end ext.", "halfWidth": "half-width",
             "medialGap": "medial gap",
             "anteriorGap": "ant./inf. gap", "height": "height", "symmetry": "asymmetry",
             "chartAP": "chart AP", "chartVertical": "chart vertical", "ear": "ear",
             "bodyGap": "incision body gap", "footGap": "zygomatic foot gap"}
    pieces = []
    for key in keys:
        value = metrics.get(key)
        if value is None:
            continue
        units = "" if key in {"insideFraction", "crossings"} else " mm"
        value = f"{value:.2f}" if isinstance(value, float) else str(value)
        pieces.append(f"{names.get(key, key)} {value}{units}")
    return "  ·  ".join(pieces)


def draw_hairline(ax, hairline, axes, normal, limits, label=None):
    closed = np.r_[hairline, hairline[:1]]
    facing = (closed - ATLAS_CENTER) @ normal > -5.
    xy = closed @ axes.T
    if label:
        visible_edges = np.flatnonzero(facing[:-1] & facing[1:])
        bounds = box(*limits[0], *limits[1])
        if not any(bounds.intersects(LineString(xy[i:i + 2])) for i in visible_edges):
            label = None
    xy[~facing] = np.nan
    ax.plot(*xy.T, color="#7B6B5A", lw=1.0, linestyle="--", alpha=.72, zorder=3, label=label)


def render(chart, meshes, landmarks, hairline, approach_name, variant_name):
    temporal = chart.variant_id in ENCLOSING_TEMPORAL_VARIANTS
    trauma = chart.approach_id == "trauma-hemispheric-flap"
    # A lateral RAS view preserves the transverse and sigmoid border axes.
    lateral = temporal or trauma or chart.approach_id == "retrosigmoid"
    level_oblique = chart.approach_id == "far-lateral" or chart.variant_id == "suboccipital-paramedian-u"
    normal = np.array([1., 0., 0.]) if lateral else orthographic_normal(chart.flap)
    if level_oblique:
        # Keep RAS Z vertical so the below-sinus rim reads at its actual height.
        normal[2] = 0.
        normal /= np.linalg.norm(normal)
    axes = _view_axes(normal)
    all_points = np.asarray(chart.incision + chart.pedicle + chart.flap
                            + chart.burr_holes + chart.drilling) @ axes.T
    padding = np.maximum(np.ptp(all_points, axis=0) * .17, 20)
    if not chart.flap:
        padding[1] = 43.
    limits = (all_points.min(axis=0) - padding, all_points.max(axis=0) + padding)
    fig = plt.figure(figsize=(10, 8), dpi=100, facecolor=PAPER)
    ax = fig.add_axes((.065, .115, .64, .675), facecolor=PAPER)
    for name, fill, outline in SILHOUETTES:
        mesh_silhouette(ax, meshes[name], axes, limits, fill, outline)
    posterior = chart.approach_id in POSTERIOR
    if posterior or trauma:
        sinus_meshes = [triangles for name, triangles in meshes["sinuses"].items()
                        if not (normal[0] > .35 and name.startswith("Left "))]
        mesh_silhouette(ax, np.concatenate(sinus_meshes), axes, limits, None, "#416ca9",
                        outline_alpha=.75 if trauma else 1.)
    if chart.flap:
        flap = np.asarray(chart.flap) @ axes.T
        ax.fill(*flap.T, facecolor=BRASS, alpha=.49, zorder=3)
        ax.plot(*np.vstack((flap, flap[0])).T, color="#806136", lw=1.5, zorder=4)
    draw_hairline(ax, hairline, axes, normal, limits, label="Hairline")
    if chart.drilling:
        drilling = np.asarray(chart.drilling) @ axes.T
        ax.fill(*drilling.T, facecolor="#C96D43", alpha=0.28, hatch="////", edgecolor="#9C431E",
                linewidth=1., zorder=4, label="Rongeur / drilling")
    if chart.burr_holes:
        holes = np.asarray(chart.burr_holes) @ axes.T
        ax.scatter(*holes.T, s=28, facecolor=PAPER, edgecolor="#715329", linewidth=1.2, zorder=6)
    if chart.pedicle:
        base = np.asarray(chart.pedicle) @ axes.T
        ax.plot(*base.T, color="#686c70", lw=1.15, linestyle=":", zorder=5, label="flap base (pedicle)")
    if chart.incision:
        path = np.asarray(chart.incision) @ axes.T
        ax.plot(*path.T, color=INCISION, lw=2.16, solid_capstyle="round", zorder=5)
    if chart.variant_id in RQM_VARIANTS and "auricularBand" in meshes:
        y_min, y_max, crown_z = meshes["auricularBand"]
        ax.axvspan(y_min, y_max, color="#a18379", alpha=0.10, zorder=0, label="Auricular root band")
        ax.plot([y_min, y_max], [crown_z, crown_z], color="#a18379", lw=1.1, linestyle=":", zorder=4)
        ax.axhline(-29.0, xmin=0.02, xmax=0.98, color="#8b5e3c", lw=0.8, linestyle="--", alpha=0.55, zorder=2)
    if ax.get_legend_handles_labels()[0]:
        ax.legend(loc="upper right", frameon=True, facecolor=PAPER, edgecolor="#d8d3c9", fontsize=8.5)
    group = "lateral"
    if posterior:
        group = "posterior"
    elif chart.approach_id in {"subfrontal", "lateral-supraorbital", "modified-lateral-supraorbital"}:
        group = "frontal"
    elif chart.approach_id == "anterior-interhemispheric":
        group = "superior"
    elif not chart.flap:
        group = "nasal"
    named = [(landmarks[key][0], landmarks[key][1]) for key in LANDMARK_GROUPS[group]]
    visible_holes = chart.burr_holes if trauma or chart.variant_id == "subfrontal-unilateral" else ()
    offsets = {LANDMARK_LABELS["zygomatic-root"]: (9, -22)} if trauma else None
    label_landmarks(ax, named, axes, limits, normal, visible_holes, preferred_offsets=offsets)

    # The inset keeps the full skin, skull and auricle contours available
    # for close crop views, using the same orthographic direction.
    head = meshes["skin"].reshape(-1, 3)
    head = head[head[:, 2] >= -150.] @ axes.T
    low, high = head.min(axis=0) - 12, head.max(axis=0) + 12
    inset = fig.add_axes((.735, .29, .20, .33), facecolor=PAPER)
    for name, fill, outline in SILHOUETTES:
        mesh_silhouette(inset, meshes[name], axes, (low, high), fill, outline)
    draw_hairline(inset, hairline, axes, normal, (low, high))
    size = limits[1] - limits[0]
    inset.add_patch(Rectangle(limits[0], *size, facecolor="none", edgecolor=INCISION,
                              linewidth=1., linestyle="--", zorder=4))
    inset.set(xlim=(low[0], high[0]), ylim=(low[1], high[1]), aspect="equal")
    inset.set_axis_off()
    inset.set_title("Detail location", fontsize=9, color="#405766", pad=8)
    scale = AnchoredSizeBar(ax.transData, 10, "10 mm", "lower left", color="#314957", frameon=True,
                           pad=.55, borderpad=.6, size_vertical=.65, sep=5)
    scale.patch.set(facecolor=PAPER, edgecolor="#d8d3c9", linewidth=.6)
    ax.add_artist(scale)
    ax.set(xlim=(limits[0][0], limits[1][0]), ylim=(limits[0][1], limits[1][1]), aspect="equal")
    ax.xaxis.set_major_locator(NullLocator())
    ax.yaxis.set_major_locator(NullLocator())
    for spine in ax.spines.values():
        spine.set_visible(False)
    m = chart.metrics
    title = fig.text(.065, .951, approach_name, fontsize=22, weight="bold", color="#1d2b36", va="top")
    title_width = title.get_window_extent(fig.canvas.get_renderer()).width
    if title_width > .87 * fig.bbox.width:
        title.set_fontsize(22 * .87 * fig.bbox.width / title_width)
    subtitle = variant_name
    if "keyholeAng" in m:
        subtitle += f"  ·  keyhole ∠ {m['keyholeAng']:.1f}° / {m['keyholeAngTangent']:.1f}° (3D / tangent)"
    fig.text(.065, .898, subtitle, fontsize=15, color=INCISION, va="top")
    first_keys = ["insideFraction", "crossings", "minGap", "rimGap3D", "ear"] if temporal else [
        "insideFraction", "crossings", "minGap", "p75", "ear",
    ]
    first = metric_text(m, first_keys)
    if trauma:
        first += f"  ·  sinus clearance {m['sinusClearance']:.2f} mm"
        second = f"Flap {m['chartAP']:.2f} × {m['chartVertical']:.2f} mm (AP × vertical)"
        second += "  ·  " + metric_text(m, ["medialGap", "bodyGap", "footGap"])
    else:
        second = metric_text(m, ["offset", "extStart", "extEnd", "halfWidth", "height", "medialGap",
                                 "symmetry", "anteriorGap", "chartAP", "chartVertical",
                                 *(["bodyGap", "footGap"] if chart.pedicle else [])])
    type_label = m["category"].capitalize() + (" · Variant flap" if m["override"] else "")
    fig.text(.065, .852, f"{type_label}  |  {first}", fontsize=9.5, color="#3f5261")
    if second:
        fig.text(.065, .827, second, fontsize=9.5, color="#3f5261")
    if lateral:
        view_label = "Lateral orthographic"
    elif level_oblique:
        view_label = "Level oblique orthographic"
    else:
        view_label = "Orthographic atlas view"
    fig.text(.065, .057, f"MNI152 RAS+  ·  {view_label}", fontsize=9, color="#405766")
    legend = [("Incision" if chart.flap else "Nostril entry", INCISION)]
    if chart.flap:
        legend += [("Bone flap", "#806136"), ("Burr holes", "#715329")]
    if posterior or trauma:
        legend.append(("Dural sinuses", "#416ca9"))
    for index, (label, color) in enumerate(reversed(legend)):
        fig.text(.935 - .115 * index, .057, label, fontsize=9, color=color, ha="right")
    destination = OUTPUT / f"{chart.approach_id}__{chart.variant_id}.png"
    fig.savefig(destination, dpi=100)
    plt.close(fig)
    return destination


def contact_sheet(paths):
    columns, thumb, gap = 6, (280, 224), 12
    rows = (len(paths) + columns - 1) // columns
    sheet = Image.new("RGB", (gap + columns * (thumb[0] + gap), gap + rows * (thumb[1] + gap)), "#e8e5dd")
    for index, path in enumerate(paths):
        row, column = divmod(index, columns)
        with Image.open(path) as image:
            sheet.paste(image.convert("RGB").resize(thumb, Image.Resampling.LANCZOS),
                        (gap + column * (thumb[0] + gap), gap + row * (thumb[1] + gap)))
    sheet.save(OUTPUT / "contact_sheet.png")


def write_metrics(charts):
    keys = list(dict.fromkeys(key for chart in charts for key in chart.metrics))
    lines = ["# Overlay validation metrics", "",
             "Distances and extents are in millimeters. Turn and keyhole angles are in degrees. "
             "Containment metrics use the 88 mm azimuthal-equidistant projection for most variants. "
             "Enclosing temporal variants use the true lateral (+X) orthographic view (RAS Y–Z). "
             "Their lateral incision-to-flap gap must be at least 6 mm for arches and 8 mm for question marks. "
             "`rimGap3D` measures the complete temporal incision against its rim in 3D. "
             "Both trauma charts also use the true lateral view. Chart extents use the orthographic plane.", "",
             "`burrRimMax` is the maximum 3D burr-hole distance to the closed flap rim. "
             "The 0.5 mm limit applies to every craniotomy. `sinusClearance` is the nearest "
             "surface distance for burr holes subject to the 1.5 mm posterior sinus gate. "
             "Across the sampled flap rim and burr holes, standard RQM must clear at least 12 mm and extended RQM at least 10 mm.", "",
             "RQM `insideFraction` is fixed to `1.000` with `crossings = 0`, requiring strict containment of both the bone flap "
             "and drilling ribbon inside the closed incision-and-pedicle region in both the 88 mm azimuthal and true lateral YZ projections. "
             "Above the ipsilateral auricular attachment root band (`earBand`), `earFlapMinZ` must stay `>= -29.0 mm` while preauricular "
             "temporal floor extension lies safely anterior (`Y = 18–30 mm`, `Z in [-50, -43] mm`). The protected foot and body gaps are "
             "measured against the rim in 3D, and `arcGap` covers the sweep above the posterior-inferior burr hole and across the crown.", "",
             "`keyholeAng` is the 3D endpoint angle, and `keyholeAngTangent` is its tangent-plane counterpart. "
             "Both must exceed 150° for both OZ variants, 135° for pterional-standard and trauma-rqm, 140° for trauma-extended-rqm, "
             "125° for insular-frontotemporal and 130° for insular-posterior-qmark. "
             "The OZ and RQM angles use the McCarty burr hole on the projected rim. "
             "The three LSO and modified LSO measurements are reported for reference.", "",
             "| Approach | Variant | " + " | ".join(keys) + " |",
             "|" + " --- |" * (len(keys) + 2)]
    for chart in charts:
        values = [chart.metrics.get(key) for key in keys]
        cells = ["—" if value is None else f"{value:.3f}" if isinstance(value, float) else str(value)
                 for value in values]
        path = f"{chart.approach_id}__{chart.variant_id}.png"
        lines.append(f"| {chart.approach_id} | [{chart.variant_id}]({path}) | " + " | ".join(cells) + " |")
    (OUTPUT / "metrics.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main():
    seeds = json.loads(SEEDS.read_text(encoding="utf-8"))
    source = APPROACHES.read_bytes().decode("utf-8")
    skull, skin, auricles = _exterior_skull(), _skin(), _auricles()
    hairline_pts = _project_hairline(skin, auricles, seeds["hairlineRas"])
    updated, *_, charts = _replace_approaches(source, seeds["approaches"], skin, skull, auricles,
                                              hairline_pts, seeds["landmarks"]["mccarty-keyhole"])
    if updated != source:
        raise ValueError("Regenerate the projected TypeScript overlays before rendering")
    sinus_meshes = load_ras_meshes(ATLAS / "veins_dural_sinuses.glb")
    sinuses = {name: mesh.triangles for name, mesh in sinus_meshes.items()
               if name in {"Torcula", "Superior sagittal sinus"} or name.endswith(("Transverse sinus", "Sigmoid sinus"))}
    meshes = {
        "skin": skin.triangles,
        "auricles": auricles.triangles,
        "skull": skull.triangles,
        "sinuses": sinuses,
        "auricularBand": _auricular_root_band(skin, auricles, side_sign=1),
    }
    catalog = CATALOG.read_text(encoding="utf-8")
    landmarks = {key: (LANDMARK_LABELS[key], np.array(json.loads(point)))
                 for _, key, point in LANDMARK.findall(catalog)}
    hairline_export = HAIRLINE.search(catalog)
    if hairline_export is None:
        raise ValueError("Regenerate the projected hairline before rendering")
    hairline = np.asarray(json.loads(re.sub(r",\s*\]$", "]", hairline_export[0].split(" = ", 1)[1])))
    landmarks.update(opisthion=("Opisthion", np.array([0., -76., -89.])),
                     c2=("C2 spinous process", np.array([0., -74., -141.])),
                     piriform=("Piriform aperture", np.array([0., 99., -88.])))
    names = {}
    approach_blocks = APPROACH.split(source)
    for approach_id, block in zip(approach_blocks[1::2], approach_blocks[2::2]):
        variant_blocks = VARIANT.split(block)
        for item_id, content in [(approach_id, variant_blocks[0]), *zip(variant_blocks[1::2], variant_blocks[2::2])]:
            names[item_id] = re.search(r"(?m)^ +name: \{ zh: '[^']+', en: '([^']+)' \},", content)[1]
    OUTPUT.mkdir(parents=True, exist_ok=True)
    paths = [render(chart, meshes, landmarks, hairline, names.get(chart.approach_id, chart.approach_id),
                    names.get(chart.variant_id, chart.variant_id)) for chart in charts]
    contact_sheet(paths)
    write_metrics(charts)
    print(f"Rendered {len(paths)} orthographic charts, the contact sheet and validation table.")


if __name__ == "__main__":
    main()
