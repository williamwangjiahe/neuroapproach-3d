"""Cranial and midline models built from representative landmarks."""

import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator

from geometry import ellipsoid, loft_annular_sheet, loft_sheet, tube
from routes import PETROSAL_SIGMOID, SAGITTAL_PATH, STRAIGHT_PATH, TORCULA, TRANSVERSE_PATH


def dura():
    def sinus_edge(points, count, start_gap=0., end_gap=0.):
        distance = np.r_[0, np.linalg.norm(np.diff(points, axis=0), axis=1).cumsum()]
        stations = np.linspace(start_gap, distance[-1] - end_gap, count)
        return CubicSpline(distance, points, bc_type="natural")(stations)

    # 1. Falx cerebri: sweeps from crista galli up frontal crest and sagittal sinus to Torcula,
    # while arching above corpus callosum and ACA A2/A3 to Straight sinus / Galen confluence.
    sagittal_points = (
        TORCULA,
        *SAGITTAL_PATH[-2:0:-1],
        (0.0, 71.0, 25.0),
        (0.0, 74.5, 16.0),
        (0.0, 75.5, 4.0),
        (0.0, 71.5, -11.0),
        (0.0, 62.0, -21.5),
        (0.0, 52.0, -24.5),
    )
    roof = sinus_edge(sagittal_points, 64, start_gap=1.5, end_gap=0.0)
    posterior_lower = sinus_edge(STRAIGHT_PATH[::-1], 24)
    # Anterior inferior free border clears Corpus callosum splenium (y=-37..-29, z=16..23) and ACA A3 (z_max 35 at y=14)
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

    # 2. Tentorium cerebelli: symmetric dome from transverse sinuses + petrous ridge (SPS)
    # rising toward Straight sinus & descending bilaterally along tentorial incisura below AChA/fornix and clear of CN III/IV.
    right_outer_pts = (
        *TRANSVERSE_PATH,
        PETROSAL_SIGMOID,
        (57.5, -47.0, -29.0),
        (46.0, -37.0, -30.5),
        (34.0, -29.0, -27.5),
        (24.0, -22.0, -25.6),
        (18.5, -14.5, -24.2),
        (16.8, -8.5, -23.6),
    )
    right_outer = sinus_edge(right_outer_pts, 30)
    outer = np.vstack((right_outer[:0:-1], right_outer * [-1, 1, 1]))
    mid_idx = len(right_outer) - 1  # index of Torcula at midline

    # Inner incisural notch + anterior petroclinoid attachment (clears Midbrain, fornix crura, CN III/IV, SCA, PCA P2, AChA)
    right_inner_pts = (
        (0.0, -41.0, 5.0),
        (8.5, -43.0, -0.8),
        (16.0, -41.5, -8.5),
        (24.8, -34.5, -13.2),
        (25.2, -24.5, -14.2),
        (23.8, -16.5, -18.0),
        (20.5, -12.5, -21.2),
        (18.0, -8.5, -23.0),
    )
    right_inner = sinus_edge(right_inner_pts, 30)
    inner = np.vstack((right_inner[:0:-1], right_inner * [-1, 1, 1]))

    tau = np.linspace(0, 1, 20)[None, :, None]
    tentorium = (1 - tau) * inner[:, None, :] + tau * outer[:, None, :]
    # Shape midline ridge along Straight sinus curve & keep lateral hemisphere tenting smoothly above cerebellum
    straight_height = PchipInterpolator(posterior_lower[:, 1], posterior_lower[:, 2])
    mid_profile = straight_height(np.clip(tentorium[mid_idx, :, 1], posterior_lower[0, 1], posterior_lower[-1, 1]))
    phi = np.linspace(0, np.pi, len(outer))
    descent = tau[..., 0] ** 2.6
    tentorium[..., 2] = (1 - descent) * inner[:, None, 2] + descent * outer[:, None, 2]
    tentorium[..., 2] += (np.sin(phi[:, None]) ** 8) * (mid_profile - tentorium[mid_idx, :, 2])
    # Lift posterior-lateral cerebellar wing while dipping clear below PCA P2 (y in [-52,-37], |x| in [20,24])
    x_abs = np.abs(tentorium[..., 0])
    y_pos = tentorium[..., 1]
    post_mask = 1.0 / (1.0 + np.exp((y_pos + 51.0) / 5.5))
    lat_mask = np.clip((x_abs - 14.0) / 12.0, 0.0, 1.0)
    tau_bell = np.exp(-((tau[..., 0] - 0.69) / 0.24) ** 2)
    pca_clear_dip = 1.0 - 0.94 * np.exp(-((y_pos + 43.0) / 7.5) ** 2) * np.exp(-((x_abs - 21.5) / 4.2) ** 2)
    tentorium[..., 2] += 9.8 * post_mask * lat_mask * tau_bell * pca_clear_dip * (1.0 - 0.85 * (np.sin(phi[:, None]) ** 10))
    # Gentle local trough in [20..24, -52..-37] so Tentorium passes smoothly between cerebellum (-14.5) and PCA P2 (-10.9..-5.5)
    tentorium[..., 2] -= 2.4 * np.exp(-((y_pos + 43.5) / 6.5) ** 2) * np.exp(-((x_abs - 21.5) / 3.8) ** 2) * (1.0 - np.exp(-((tau[..., 0]) / 0.15) ** 2))

    # 3. Falx cerebelli: midline posterior fossa vertical fold beneath Torcula along internal occipital crest.
    fc_post_pts = (
        (0.0, -115.0, -39.2),
        (0.0, -111.0, -48.0),
        (0.0, -104.0, -56.0),
        (0.0, -96.0, -64.0),
        (0.0, -87.0, -71.0),
    )
    fc_ant_pts = (
        (0.0, -94.0, -39.2),
        (0.0, -90.5, -47.0),
        (0.0, -85.0, -55.0),
        (0.0, -78.0, -63.0),
        (0.0, -78.0, -71.0),
    )
    fc_post = sinus_edge(fc_post_pts, 20)
    fc_ant = sinus_edge(fc_ant_pts, 20)
    v_fc = np.linspace(0.0, 1.0, 10)[None, :, None]
    falx_cerebelli = (1 - v_fc) * fc_ant[:, None, :] + v_fc * fc_post[:, None, :]
    falx_cerebelli[..., 0] = 0.0

    # 4. Diaphragma sellae: perforated annular roof over pituitary gland, clearing infundibulum & chiasm.
    theta = np.linspace(0.0, 2.0 * np.pi, 36, endpoint=False)
    rho = np.linspace(0.0, 1.0, 6)
    cx, cy, cz = 0.0, 3.0, -18.8
    r_in_x, r_in_y = 2.35, 2.25
    r_out_x, r_out_y = 9.0, 5.2
    rx = r_in_x + (r_out_x - r_in_x) * rho[None, :]
    ry = r_in_y + (r_out_y - r_in_y) * rho[None, :]
    diaph = np.empty((len(theta), len(rho), 3), dtype=float)
    diaph[..., 0] = rx * np.cos(theta)[:, None] + cx
    diaph[..., 1] = ry * np.sin(theta)[:, None] + cy
    # Slight upward cup toward lateral sellar/interclinoid rim
    diaph[..., 2] = cz + 0.45 * (rho[None, :] ** 2)

    # 5. Clival dura: curved retroclival dural sheet between bony clivus & basilar/brainstem/CN VI.
    z_cliv = np.linspace(-25.0, -64.0, 24)
    y_cliv_mid = PchipInterpolator([-64.0, -54.0, -44.0, -34.0, -25.0], [-14.0, -8.8, -5.0, -4.0, -3.5])(z_cliv)
    half_w = PchipInterpolator([-64.0, -44.0, -25.0], [8.5, 9.5, 10.0])(z_cliv)
    s_cliv = np.linspace(-1.0, 1.0, 15)
    clivus = np.empty((len(z_cliv), len(s_cliv), 3), dtype=float)
    clivus[..., 0] = half_w[:, None] * s_cliv[None, :]
    # Concave anterior-curved gutter cradling basilar artery safely behind clivus
    clivus[..., 1] = y_cliv_mid[:, None] + 1.3 * (s_cliv[None, :] ** 2)
    clivus[..., 2] = z_cliv[:, None]

    # 6. Bilateral cavernous sinus dural wall: lateral parasellar dura sheath exterior to Cavernous sinus,
    # curving gently over the posterior roof while clearing ICA C5/C6, Ophthalmic, Olfactory tract & CN VI.
    def make_cavernous_dura(side_sign):
        cs_y = np.linspace(-9.5, 9.5, 20)
        u_angle = np.linspace(0.0, 1.0, 14)
        surf = np.empty((len(cs_y), len(u_angle), 3), dtype=float)
        # Keep anterior superior edge below CN VI trajectory (z >= -23.6 at y >= -4) and lateral to CS (x <= 19.8)
        roof_reach = np.clip(((-4.5 - cs_y) / 4.5), 0.0, 1.0)
        x_top = 20.5 - 3.6 * roof_reach[:, None]
        x_lat = PchipInterpolator([-9.5, 0.0, 9.5], [20.7, 20.9, 20.5])(cs_y)[:, None]
        z_top = PchipInterpolator([-9.5, -3.5, 9.5], [-21.6, -24.1, -24.2])(cs_y)[:, None]
        z_bot = PchipInterpolator([-9.5, 0.0, 9.5], [-29.0, -28.0, -27.4])(cs_y)[:, None]
        ang = u_angle * (np.pi * 0.5)
        x_profile = x_top + (x_lat - x_top) * np.sin(ang)[None, :] + 0.35 * np.sin(np.pi * u_angle)[None, :]
        z_profile = z_bot + (z_top - z_bot) * np.cos(ang)[None, :]
        surf[..., 0] = side_sign * x_profile
        surf[..., 1] = cs_y[:, None]
        surf[..., 2] = z_profile
        return loft_sheet(surf, 0.45, 0)

    # 7. Bilateral Meckel cave dura: dorsal & superolateral dural canopy from porus trigeminus anteriorward.
    def make_meckel_dura(side_sign):
        mc_y = np.linspace(-18.0, -8.8, 16)
        v_arc = np.linspace(-1.0, 1.0, 14)
        surf = np.empty((len(mc_y), len(v_arc), 3), dtype=float)
        cx_line = PchipInterpolator([-18.0, -14.5, -8.8], [20.4, 23.0, 25.8])(mc_y)
        cz_top = PchipInterpolator([-18.0, -14.5, -8.8], [-24.9, -24.4, -23.7])(mc_y)
        ang = v_arc * 1.15
        radius_x = 3.8
        radius_z = 2.6
        surf[..., 0] = side_sign * (cx_line[:, None] + radius_x * np.sin(ang)[None, :] + 0.6)
        surf[..., 1] = mc_y[:, None]
        surf[..., 2] = cz_top[:, None] - radius_z * (1.0 - np.cos(ang))[None, :]
        return loft_sheet(surf, 0.52, 2)

    return {
        "Falx cerebri": loft_sheet(falx, 0.68, 0),
        "Tentorium cerebelli": loft_sheet(tentorium, 0.95, 2),
        "Falx cerebelli": loft_sheet(falx_cerebelli, 0.70, 0),
        "Diaphragma sellae": loft_annular_sheet(diaph, 0.60, 2),
        "Clival dura": loft_sheet(clivus, 0.70, 1),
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
