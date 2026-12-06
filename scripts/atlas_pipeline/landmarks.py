"""Cranial and midline models built from representative landmarks."""

import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator

from geometry import ellipsoid, loft_sheet, tube
from routes import SAGITTAL_PATH, STRAIGHT_PATH, TRANSVERSE_PATH


def dura():
    def sinus_edge(points, count, start_gap=0., end_gap=0.):
        distance = np.r_[0, np.linalg.norm(np.diff(points, axis=0), axis=1).cumsum()]
        stations = np.linspace(start_gap, distance[-1] - end_gap, count)
        return CubicSpline(distance, points, bc_type="natural")(stations)

    roof = sinus_edge(SAGITTAL_PATH[::-1], 81, start_gap=1.5, end_gap=12.)
    posterior_lower = sinus_edge(STRAIGHT_PATH[::-1], 40)
    y = np.linspace(posterior_lower[-1, 1], 67, 42)[1:]
    lower_z = PchipInterpolator([-41, -35, 20, 46, 67], [5, 17, 38, 32, 27])(y)
    lower = np.vstack((posterior_lower, np.column_stack((np.zeros_like(y), y, lower_z))))
    t = np.linspace(0, 1, 18)[None, :, None]
    falx = (1 - t) * lower[:, None, :] + t * roof[:, None, :]
    falx[..., 0] = .18 * np.sin(falx[..., 1] / 20) * (1 - t[..., 0])

    right = sinus_edge(TRANSVERSE_PATH, 38)
    outer = np.vstack((right[:0:-1], right * [-1, 1, 1]))
    phi = np.linspace(0, np.pi, len(outer))
    inner = np.column_stack((22 * np.cos(phi), -28 - 18 * np.sin(phi), 9 + 3 * np.sin(phi)))
    t = np.linspace(0, 1, 42)[None, :, None]
    tentorium = (1 - t) * inner[:, None, :] + t * outer[:, None, :]
    descent = t[..., 0] ** 3
    tentorium[..., 2] = (1 - descent) * inner[:, None, 2] + descent * outer[:, None, 2]
    straight_height = PchipInterpolator(posterior_lower[:, 1], posterior_lower[:, 2])
    midline = len(outer) // 2
    center = straight_height(tentorium[midline, :, 1])
    tentorium[..., 2] += np.sin(phi[:, None]) ** 12 * (center - tentorium[midline, :, 2])
    return {"Falx cerebri": loft_sheet(falx, 0.85, 0),
            "Tentorium cerebelli": loft_sheet(tentorium, 1.15, 2)}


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
