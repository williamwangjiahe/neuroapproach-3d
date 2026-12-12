"""Cranial and midline models built from representative landmarks."""

import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.spatial import cKDTree
import trimesh

from atlas_spec import ATLAS
from geometry import (
    ellipsoid, fast_contains, load_ras_meshes, loft_annular_sheet, loft_sheet,
    stencil_z_bounds, tube, vertical_z_bounds,
)
from routes import PETROSAL_SIGMOID, SAGITTAL_PATH, STRAIGHT_PATH, TORCULA, TRANSVERSE_PATH

_DURA_REF_KEYS = (
    "cortex_left",
    "cortex_right",
    "cerebellum",
    "brainstem",
    "hippocampus_left",
    "hippocampus_right",
    "ventricles",
)

# Exact SCIT paramedian corridor waypoints (mirrored left/right) matching src/components/viewport/surgicalGeometry.ts
_SCIT_PARAMEDIAN_RIGHT = (
    (27.25, -120.75, -54.5),
    (20.0, -90.0, -33.0),
    (16.0, -72.0, -13.0),
    (8.0, -54.0, -4.0),
    (0.0, -31.0, 3.0),
)


def _load_dura_references(reference_meshes=None):
    refs = {}
    for key in _DURA_REF_KEYS:
        if reference_meshes and key in reference_meshes:
            refs[key] = reference_meshes[key]
        else:
            parts = load_ras_meshes(ATLAS / f"{key}.glb")
            refs[key] = (trimesh.util.concatenate(list(parts.values())), parts)
    return refs


def _centripetal_curve(points, samples=241):
    pts = np.asarray(points, dtype=float)
    padded = [pts[0], *pts, pts[-1]]
    out = []
    n_per = max(2, samples // (len(pts) - 1))
    for i in range(1, len(padded) - 2):
        p0, p1, p2, p3 = padded[i - 1], padded[i], padded[i + 1], padded[i + 2]
        t0 = 0.0
        t1 = t0 + max(1e-4, float(np.linalg.norm(p1 - p0)) ** 0.5)
        t2 = t1 + max(1e-4, float(np.linalg.norm(p2 - p1)) ** 0.5)
        t3 = t2 + max(1e-4, float(np.linalg.norm(p3 - p2)) ** 0.5)
        for t in np.linspace(t1, t2, n_per, endpoint=(i == len(padded) - 3)):
            a1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1
            a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
            a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
            b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
            b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
            out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    return np.asarray(out)


def dura(reference_meshes=None):
    refs = _load_dura_references(reference_meshes)
    cortex_l = refs["cortex_left"][0]
    cortex_r = refs["cortex_right"][0]
    cereb = refs["cerebellum"][0]
    bstem = refs["brainstem"][0]
    hip_l = refs["hippocampus_left"][0]
    hip_r = refs["hippocampus_right"][0]
    th_l = refs["ventricles"][1]["Left temporal horn"]
    th_r = refs["ventricles"][1]["Right temporal horn"]

    def sinus_edge(points, count, start_gap=0., end_gap=0.):
        distance = np.r_[0, np.linalg.norm(np.diff(points, axis=0), axis=1).cumsum()]
        stations = np.linspace(start_gap, distance[-1] - end_gap, count)
        return CubicSpline(distance, points, bc_type="natural")(stations)

    # 1. Falx cerebri: sweeps from crista galli up frontal crest and sagittal sinus (raised at parietal vertex)
    # to Torcula, arching cleanly above corpus callosum and ACA A2/A3 to Straight sinus / Galen confluence.
    sagittal_points = (
        TORCULA,
        *SAGITTAL_PATH[-2:4:-1],
        (0.0, -33.0, 79.8),
        (0.0, -18.0, 79.6),
        (0.0, -8.0, 77.6),
        *SAGITTAL_PATH[2:0:-1],
        (0.0, 71.0, 25.0),
        (0.0, 74.5, 16.0),
        (0.0, 75.5, 4.0),
        (0.0, 71.5, -11.0),
        (0.0, 62.0, -21.5),
        (0.0, 52.0, -24.5),
    )
    roof = sinus_edge(sagittal_points, 64, start_gap=1.5, end_gap=0.0)
    posterior_lower = sinus_edge(STRAIGHT_PATH[::-1], 24)
    ant_y = np.array([
        posterior_lower[-1, 1], -40.5, -37.0, -24.0, 0.0, 14.0, 29.0, 41.0, 48.0, 52.0,
    ])
    ant_z = np.array([
        posterior_lower[-1, 2], 16.0, 24.5, 32.0, 37.5, 37.5, 34.0, 23.0, 4.0, -24.5,
    ])
    u_ant = np.linspace(0.0, 1.0, len(ant_y))
    u_sample = np.linspace(0.0, 1.0, 41)[1:]
    lower_y = PchipInterpolator(u_ant, ant_y)(u_sample)
    lower_z = PchipInterpolator(u_ant, ant_z)(u_sample)
    lower = np.vstack((posterior_lower, np.column_stack((np.zeros_like(lower_y), lower_y, lower_z))))
    t = np.linspace(0, 1, 12)[None, :, None]
    falx = (1 - t) * lower[:, None, :] + t * roof[:, None, :]
    falx[..., 0] = 0.0

    # 2. Tentorium cerebelli: attached continuously along transverse sinuses -> petrous ridge / SPS,
    # framing the midbrain/pons incisura outside brainstem and CN V root, and fitted inside the
    # true supratentorial/infratentorial anatomical cleft with zero parenchymal penetration.
    right_outer_pts = (
        *TRANSVERSE_PATH,
        PETROSAL_SIGMOID,
        (54.0, -39.0, -36.0),
        (40.0, -32.0, -34.0),
        (30.2, -26.2, -31.2),
        (24.4, -23.2, -30.7),
        (18.2, -16.0, -29.8),
        (15.6, -11.5, -29.6),
    )
    right_outer = sinus_edge(right_outer_pts, 36)
    outer = np.vstack((right_outer[:0:-1], right_outer * [-1, 1, 1]))
    mid_idx = len(right_outer) - 1

    right_inner_pts = (
        (0.0, -41.0, 5.0),
        (7.2, -41.5, -0.8),
        (13.5, -39.5, -7.8),
        (18.6, -34.5, -13.5),
        (21.4, -29.0, -16.8),
        (22.5, -24.5, -21.5),
        (21.6, -22.6, -30.6),
        (19.6, -17.5, -30.2),
        (15.6, -11.5, -29.6),
    )
    right_inner = sinus_edge(right_inner_pts, 36)
    inner = np.vstack((right_inner[:0:-1], right_inner * [-1, 1, 1]))

    tau = np.linspace(0, 1, 24)[None, :, None]
    tentorium = (1 - tau) * inner[:, None, :] + tau * outer[:, None, :]
    straight_height = PchipInterpolator(posterior_lower[:, 1], posterior_lower[:, 2])
    mid_profile = straight_height(np.clip(tentorium[mid_idx, :, 1], posterior_lower[0, 1], posterior_lower[-1, 1]))
    phi = np.linspace(0, np.pi, len(outer))
    descent = tau[..., 0] ** 2.2
    tentorium[..., 2] = (1 - descent) * inner[:, None, 2] + descent * outer[:, None, 2]
    tentorium[..., 2] += (np.sin(phi[:, None]) ** 8) * (mid_profile - tentorium[mid_idx, :, 2])
    x_abs = np.abs(tentorium[..., 0])
    y_pos = tentorium[..., 1]
    scit_arch = np.exp(-((y_pos + 66.0) / 14.0) ** 2) * np.exp(-((x_abs - 14.0) / 10.0) ** 2)
    tentorium[..., 2] += 7.5 * scit_arch * (1.0 - np.sin(phi[:, None]) ** 10)

    n_u, n_v = tentorium.shape[:2]
    xy_flat = tentorium[..., :2].reshape(-1, 2)
    cb_top = stencil_z_bounds(cereb, xy_flat, radius=0.55, mode="max").reshape(n_u, n_v)
    bs_top = stencil_z_bounds(bstem, xy_flat, radius=0.55, mode="max").reshape(n_u, n_v)
    th_l_bot = stencil_z_bounds(th_l, xy_flat, radius=0.55, mode="min").reshape(n_u, n_v)
    th_r_bot = stencil_z_bounds(th_r, xy_flat, radius=0.55, mode="min").reshape(n_u, n_v)
    cx_l_bot = stencil_z_bounds(cortex_l, xy_flat, radius=0.55, mode="min").reshape(n_u, n_v)
    cx_r_bot = stencil_z_bounds(cortex_r, xy_flat, radius=0.55, mode="min").reshape(n_u, n_v)
    hp_l_bot = stencil_z_bounds(hip_l, xy_flat, radius=0.55, mode="min").reshape(n_u, n_v)
    hp_r_bot = stencil_z_bounds(hip_r, xy_flat, radius=0.55, mode="min").reshape(n_u, n_v)

    is_left = tentorium[..., 0] < 0
    is_right = tentorium[..., 0] > 0
    supra_bot = np.full((n_u, n_v), np.nan)
    for mask, cx_b, hp_b, th_b in ((is_left, cx_l_bot, hp_l_bot, th_l_bot), (is_right, cx_r_bot, hp_r_bot, th_r_bot)):
        stack = np.stack([cx_b, hp_b, th_b], axis=0)
        valid = np.any(np.isfinite(stack), axis=0)
        mval = np.full((n_u, n_v), np.nan)
        mval[valid] = np.nanmin(stack[:, valid], axis=0)
        supra_bot[mask] = mval[mask]

    infra_top = cb_top.copy()
    use_bs = np.isfinite(bs_top) & (bs_top < -12.0)
    both_inf = np.isfinite(infra_top) & use_bs
    infra_top[both_inf] = np.maximum(infra_top[both_inf], bs_top[both_inf])
    infra_top[~np.isfinite(infra_top) & use_bs] = bs_top[~np.isfinite(infra_top) & use_bs]

    # Protect bilateral SCIT paramedian corridors under posterior tentorium while keeping cortex clear.
    scit_pts = np.vstack([
        _centripetal_curve(_SCIT_PARAMEDIAN_RIGHT, 241),
        _centripetal_curve([(-x, y, z) for x, y, z in _SCIT_PARAMEDIAN_RIGHT], 241),
    ])
    scit_sub = scit_pts[(scit_pts[:, 1] >= -76.0) & (scit_pts[:, 1] <= -50.0)]
    sd_xy, s_idx = cKDTree(scit_sub[:, :2]).query(xy_flat, k=1)
    near_scit = (sd_xy < 3.8).reshape(n_u, n_v)
    scit_floor = scit_sub[s_idx, 2].reshape(n_u, n_v) + 0.30

    # Keep clear below Dandy vein and above the CN V porus trigeminus roof.
    dandy_ceil = np.where((x_abs >= 22.5) & (x_abs <= 31.5) & (y_pos >= -27.2) & (y_pos <= -23.2), -29.85, np.inf)
    cn5_porus_mask = (x_abs >= 16.5) & (x_abs <= 24.8) & (y_pos >= -22.2) & (y_pos <= -13.5)

    fixed = np.zeros((n_u, n_v), dtype=bool)
    fixed[mid_idx, :] = True
    fixed[:, -1] = tentorium[:, -1, 1] < -60.0

    half_t = 0.21
    margin = half_t + 0.24
    z_orig = tentorium[..., 2].copy()
    z_lo = np.full((n_u, n_v), -1e6)
    z_hi = np.full((n_u, n_v), +1e6)
    has_inf = np.isfinite(infra_top)
    has_sp = np.isfinite(supra_bot)
    both = has_inf & has_sp
    z_lo[has_inf & ~has_sp] = infra_top[has_inf & ~has_sp] + margin
    z_hi[has_sp & ~has_inf] = supra_bot[has_sp & ~has_inf] - margin
    lo_b = infra_top[both] + margin
    hi_b = supra_bot[both] - margin
    mid_b = 0.5 * (infra_top[both] + supra_bot[both])
    z_lo[both] = np.where(lo_b <= hi_b, lo_b, mid_b)
    z_hi[both] = np.where(lo_b <= hi_b, hi_b, mid_b)
    z_hi = np.minimum(z_hi, dandy_ceil)
    porus_cap = np.where(np.isfinite(supra_bot), supra_bot - half_t - 0.15, np.inf)
    z_lo = np.where(cn5_porus_mask, np.minimum(porus_cap, np.maximum(z_lo, -31.8)), z_lo)
    scit_hi_cap = np.where(np.isfinite(supra_bot), supra_bot - half_t - 0.04, np.inf)
    z_lo = np.where(near_scit, np.minimum(scit_hi_cap, np.maximum(z_lo, scit_floor)), z_lo)
    z_hi = np.where((near_scit | cn5_porus_mask) & (z_hi < z_lo), z_lo, z_hi)
    bad = z_lo > z_hi
    if bad.any():
        mid_fix = 0.5 * (z_lo[bad] + z_hi[bad])
        z_lo[bad] = mid_fix
        z_hi[bad] = mid_fix

    z = np.where(fixed, z_orig, np.clip(z_orig, z_lo, z_hi))
    for _ in range(28):
        z_new = z.copy()
        for i in range(1, n_u - 1):
            for j in range(0, n_v):
                if fixed[i, j]:
                    continue
                nbrs = [z[i - 1, j], z[i + 1, j]]
                if j > 0:
                    nbrs.append(z[i, j - 1])
                if j < n_v - 1:
                    nbrs.append(z[i, j + 1])
                z_new[i, j] = 0.55 * z[i, j] + 0.45 * (sum(nbrs) / len(nbrs))
        z = np.where(fixed, z_orig, np.clip(z_new, z_lo, z_hi))
    tentorium[..., 2] = np.where(fixed, z_orig, np.clip(z, z_lo, z_hi))

    # Snap any tight-cleft vertex whose top/bottom face touches cortex/cerebellum directly to exact vertical midpoint.
    for _ in range(4):
        tent_test = loft_sheet(tentorium, 2.0 * half_t, 2)
        n_grid = n_u * n_v
        top_pts = tent_test.vertices[:n_grid]
        bot_pts = tent_test.vertices[n_grid:]
        bad_supra = np.zeros(n_grid, dtype=bool)
        for obs in (cortex_l, cortex_r, hip_l, hip_r):
            bad_supra |= fast_contains(obs, top_pts) | fast_contains(obs, bot_pts)
        bad_supra |= fast_contains(th_l, top_pts) | fast_contains(th_r, top_pts)
        bad_infra = (
            fast_contains(cereb, bot_pts) | fast_contains(cereb, top_pts)
            | fast_contains(bstem, bot_pts) | fast_contains(bstem, top_pts)
        )
        bad_any = bad_supra | bad_infra
        if not bad_any.any():
            break
        z_flat = tentorium[..., 2].ravel()
        for gi in np.nonzero(bad_any)[0]:
            xy_one = xy_flat[gi:gi + 1]
            _, bmax = vertical_z_bounds(cereb, xy_one)
            cm = cortex_l if xy_one[0, 0] < 0 else cortex_r
            cmin, _ = vertical_z_bounds(cm, xy_one)
            if np.isfinite(bmax[0]) and np.isfinite(cmin[0]):
                z_flat[gi] = 0.5 * (bmax[0] + cmin[0])
            elif bad_supra[gi]:
                z_flat[gi] -= 0.05
            else:
                z_flat[gi] += 0.05
        tentorium[..., 2] = z_flat.reshape(n_u, n_v)

    # 3. Falx cerebelli: midline posterior fossa vertical fold meeting tentorial underside & internal occipital crest
    # while hugging the posterior cerebellar notch closely.
    fc_post_pts = (
        (0.0, -117.0, -37.8),
        (0.0, -114.5, -45.0),
        (0.0, -110.5, -51.0),
        (0.0, -104.0, -56.0),
        (0.0, -100.5, -62.0),
        (0.0, -97.5, -67.0),
        (0.0, -93.5, -71.0),
    )
    fc_ant_pts = (
        (0.0, -87.0, -37.8),
        (0.0, -81.0, -45.0),
        (0.0, -74.0, -50.5),
        (0.0, -68.0, -55.5),
        (0.0, -65.5, -60.0),
        (0.0, -63.0, -65.0),
        (0.0, -66.0, -71.0),
    )
    fc_post = sinus_edge(fc_post_pts, 24)
    fc_ant = sinus_edge(fc_ant_pts, 24)
    v_fc = np.linspace(0.0, 1.0, 10)[None, :, None]
    falx_cerebelli = (1 - v_fc) * fc_ant[:, None, :] + v_fc * fc_post[:, None, :]
    falx_cerebelli[..., 0] = 0.0

    # 4. Diaphragma sellae: concentric annular roof around infundibulum at z=-18.8 (y=3.4), clearing optic chiasm.
    theta = np.linspace(0.0, 2.0 * np.pi, 36, endpoint=False)
    rho = np.linspace(0.0, 1.0, 6)
    cx, cy, cz = 0.0, 3.4, -18.8
    r_in_x, r_in_y = 2.35, 2.25
    r_out_x, r_out_y = 9.0, 5.2
    rx = r_in_x + (r_out_x - r_in_x) * rho[None, :]
    ry = r_in_y + (r_out_y - r_in_y) * rho[None, :]
    diaph = np.empty((len(theta), len(rho), 3), dtype=float)
    diaph[..., 0] = rx * np.cos(theta)[:, None] + cx
    diaph[..., 1] = ry * np.sin(theta)[:, None] + cy
    diaph[..., 2] = cz + 0.45 * (rho[None, :] ** 2)

    # 5. Clival dura: curved retroclival dural sheet from dorsum sellae down to foramen magnum anterior rim,
    # staying clear of skull_vault/skull_base and basilar/brainstem/CN VI.
    z_cliv = np.linspace(-24.0, -64.0, 26)
    y_cliv_mid = PchipInterpolator([-64.0, -54.0, -44.0, -34.0, -24.0], [-13.2, -8.4, -5.0, -3.8, -3.5])(z_cliv)
    half_w = PchipInterpolator([-64.0, -44.0, -24.0], [8.5, 9.5, 10.0])(z_cliv)
    s_cliv = np.linspace(-1.0, 1.0, 15)
    clivus = np.empty((len(z_cliv), len(s_cliv), 3), dtype=float)
    clivus[..., 0] = half_w[:, None] * s_cliv[None, :]
    clivus[..., 1] = y_cliv_mid[:, None] + 1.3 * (s_cliv[None, :] ** 2)
    clivus[..., 2] = z_cliv[:, None]

    # 6. Bilateral cavernous sinus dural wall strictly inside the extradural parasellar window
    # (clear of medial temporal cortex, amygdala/hippocampus head, ICA C4-C6, Ophthalmic & CN III-VI).
    def make_cavernous_dura(side_sign):
        cs_y = np.linspace(-8.5, 10.5, 22)
        u_angle = np.linspace(0.0, 1.0, 14)
        surf = np.empty((len(cs_y), len(u_angle), 3), dtype=float)
        x_lat = PchipInterpolator([-8.5, -4.0, 0.0, 4.0, 10.5], [16.5, 18.4, 18.4, 18.8, 19.4])(cs_y)[:, None]
        x_top = PchipInterpolator([-8.5, -4.0, 0.0, 4.0, 10.5], [14.8, 16.5, 17.6, 17.6, 17.2])(cs_y)[:, None]
        z_top = PchipInterpolator([-8.5, -4.0, 0.0, 4.0, 10.5], [-28.8, -26.8, -26.8, -26.6, -24.5])(cs_y)[:, None]
        z_bot = PchipInterpolator([-8.5, -4.0, 0.0, 4.0, 10.5], [-32.2, -31.8, -31.2, -31.2, -30.5])(cs_y)[:, None]
        ang = u_angle * (np.pi * 0.5)
        x_profile = x_top + (x_lat - x_top) * np.sin(ang)[None, :] + 0.25 * np.sin(np.pi * u_angle)[None, :]
        z_profile = z_bot + (z_top - z_bot) * np.cos(ang)[None, :]
        surf[..., 0] = side_sign * x_profile
        surf[..., 1] = cs_y[:, None]
        surf[..., 2] = z_profile
        return loft_sheet(surf, 0.45, 0)

    # 7. Bilateral Meckel cave dura: subtemporal petrous-apex extradural canopy snugly enveloping
    # the calibrated trigeminal ganglion and cave root strictly below temporal cortex & hippocampus.
    def make_meckel_dura(side_sign):
        mc_y = np.linspace(-15.8, -9.2, 20)
        v_arc = np.linspace(-1.0, 1.0, 18)
        surf = np.empty((len(mc_y), len(v_arc), 3), dtype=float)
        cx_line = PchipInterpolator([-15.8, -13.2, -11.0, -9.2], [23.8, 25.4, 26.8, 27.9])(mc_y)
        cz_axis = PchipInterpolator([-15.8, -13.2, -11.0, -9.2], [-37.7, -38.5, -39.0, -39.3])(mc_y)
        rx_line = PchipInterpolator([-15.8, -13.2, -11.0, -9.2], [3.65, 3.95, 4.15, 4.25])(mc_y)
        rz_line = PchipInterpolator([-15.8, -13.2, -11.0, -9.2], [2.90, 3.08, 3.18, 3.22])(mc_y)
        ang = v_arc * 1.10
        surf[..., 0] = side_sign * (cx_line[:, None] + rx_line[:, None] * np.sin(ang)[None, :])
        surf[..., 1] = mc_y[:, None]
        surf[..., 2] = cz_axis[:, None] + rz_line[:, None] * np.cos(ang)[None, :]
        xy_mc = surf[..., :2].reshape(-1, 2)
        cm = cortex_l if side_sign < 0 else cortex_r
        hm = hip_l if side_sign < 0 else hip_r
        c_bot = stencil_z_bounds(cm, xy_mc, radius=0.9, mode="min").reshape(surf.shape[:2])
        h_bot = stencil_z_bounds(hm, xy_mc, radius=0.9, mode="min").reshape(surf.shape[:2])
        stack = np.stack([c_bot, h_bot], axis=0)
        valid = np.any(np.isfinite(stack), axis=0)
        s_bot = np.full(surf.shape[:2], np.nan)
        s_bot[valid] = np.nanmin(stack[:, valid], axis=0)
        has_s = np.isfinite(s_bot)
        surf[..., 2] = np.where(has_s, np.minimum(surf[..., 2], s_bot - 0.50), surf[..., 2])
        return loft_sheet(surf, 0.42, 2)

    return {
        "Falx cerebri": loft_sheet(falx, 0.64, 0),
        "Tentorium cerebelli": loft_sheet(tentorium, 2.0 * half_t, 2),
        "Falx cerebelli": loft_sheet(falx_cerebelli, 0.66, 0),
        "Diaphragma sellae": loft_annular_sheet(diaph, 0.58, 2),
        "Clival dura": loft_sheet(clivus, 0.68, 1),
        "Left cavernous sinus dural wall": make_cavernous_dura(-1),
        "Right cavernous sinus dural wall": make_cavernous_dura(1),
        "Left Meckel cave dura": make_meckel_dura(-1),
        "Right Meckel cave dura": make_meckel_dura(1),
    }


def midline():
    return {
        "corpus_callosum": {
            "Corpus callosum rostrum, genu, body and splenium": tube(
                [(0, 19, 2), (0, 27, 6), (0, 28, 17), (0, 18, 24), (0, 0, 25),
                 (0, -22, 23), (0, -36, 16), (0, -37, 11)],
                (2.2, 3.6, 4.4, 4.2, 3.0, 2.8, 5.0, 4.4), aspect=.68,
            ),
            **{f"{side} fornix": tube(
                [(sign * x, y, z) for x, y, z in
                 [(23, -37, -9), (12, -36, 5), (4, -28, 15), (2, -13, 17), (3, -1, 12), (4, 2, 1)]],
                (1.0, 1.4, 1.7, 1.6, 1.4, 1.15),
            ) for side, sign in (("Left", -1), ("Right", 1))},
        },
        "pituitary_sella": {
            "Pituitary gland": ellipsoid((0, 4, -24), (7, 5, 4)),
            "Infundibulum": tube([(0, 4, -21), (0, 2, -16), (0, 0, -12)], (1.65, 1.1, 1.05)),
        },
        "pineal": {"Pineal gland": ellipsoid((0, -31, 2), (3.5, 4.2, 3.1), tilt_yz=20)},
    }
