"""Named vessel and nerve centerlines for the educational RAS model.

Coordinates are representative landmarks for a typical branching pattern.
They are authored paths, without individual vascular or nerve segmentation.
"""

from geometry import segmented_tube, tube


def route(radii, *points, aspect=1):
    return points, radii, aspect


def path_meshes(routes, side=None):
    sign = -1 if side == "left" else 1
    prefix = f"{side.title()} " if side else ""
    return {
        prefix + name: tube([(sign * x, y, z) for x, y, z in points], radii, aspect=aspect)
        for name, (points, radii, aspect) in routes.items()
    }


def bilateral(routes):
    return {**path_meshes(routes, "left"), **path_meshes(routes, "right")}


def bilateral_segmented(segment_defs, *, sides=16):
    out = {}
    for side, sign in (("Left", -1), ("Right", 1)):
        mirrored = [
            (f"{side} {name}", radii, [(sign * x, y, z) for x, y, z in points])
            for name, radii, points in segment_defs
        ]
        out.update(segmented_tube(mirrored, sides=sides))
    return out


def _mca_meshes(side, distal_routes):
    sign = -1 if side == "Left" else 1
    def side_pts(points):
        return [(sign * x, y, z) for x, y, z in points]

    out = {
        f"{side} MCA M1": tube(side_pts(MCA_M1_POINTS), MCA_M1_RADII, sides=16),
        f"{side} MCA superior M2": tube(side_pts(MCA_SUP_M2_POINTS), MCA_SUP_M2_RADII, sides=14),
        f"{side} MCA inferior M2": tube(side_pts(MCA_INF_M2_POINTS), MCA_INF_M2_RADII, sides=14),
    }
    for name, (points, radii, aspect) in MCA_LENTICULOSTRIATES.items():
        out[f"{side} {name}"] = tube(side_pts(points), radii, sides=12, aspect=aspect)

    parent_embeds = {
        "frontal opercular": (sign * 46.52, -8.78, 8.48),
        "rolandic opercular": (sign * 46.52, -8.78, 8.48),
        "temporal opercular": (sign * 48.50, -19.50, 0.66),
        "parietal opercular": (sign * 48.50, -19.50, 0.66),
    }
    for m3_suf, m4_suf in (
        ("frontal opercular", "frontal cortical"),
        ("rolandic opercular", "rolandic cortical"),
        ("temporal opercular", "temporal cortical"),
        ("parietal opercular", "parietal cortical"),
    ):
        k3 = f"{side} MCA M3 {m3_suf}"
        k4 = f"{side} MCA M4 {m4_suf}"
        p3, r3, _ = distal_routes[k3]
        p4, r4, _ = distal_routes[k4]
        pts3 = (parent_embeds[m3_suf],) + tuple(p3)
        rad3 = (r3[0],) + tuple(r3[:-1]) + (r4[0],)
        out.update(segmented_tube([(k3, rad3, pts3), (k4, r4, p4)], sides=14))
    return out


ICA_TIP = (13.0, 6.0, -9.0)
PCOM_ORIGIN = (13.6, 5.1, -15.4)
ACHA_ORIGIN = (13.4, 5.4, -12.6)
PCA_JUNCTION = (12.0, -14.0, -13.5)
BASILAR_TIP = (0.0, -14.5, -15.5)
ACOM = (1.5, 19.0, -3.0)
TORCULA = (0.0, -117.0, -37.0)
GALEN = (0.0, -41.0, 5.0)
SOF = (27.0, 31.0, -22.0)
SOF_OCULAR = (25.6, 31.0, -20.2)
SOF_V1 = (28.6, 31.0, -22.8)
IAC = (43.0, -28.0, -37.5)
JUGULAR = (25.0, -33.0, -62.0)
JUGULAR_PARS_NERVOSA = (22.6, -29.8, -60.4)
TRANSVERSE_SIGMOID = (66.0, -67.0, -43.0)
PETROSAL_SIGMOID = (63.0, -58.0, -47.0)
GALEN_ORIGIN = (0.0, -35.0, 9.0)
GALEN_BASAL_ENTRY = (0.0, -37.2, 7.6)
TRANSVERSE_PATH = (TORCULA, (28, -118, -39), (42, -103, -40), (52, -88, -40), TRANSVERSE_SIGMOID)
STRAIGHT_PATH = (GALEN, (0, -51, 6), (0, -61, 5), (0, -70, -3), (0, -76, -6),
                 (0, -84, -16), TORCULA)
SAGITTAL_PATH = (
    (0, 71, 25), (0, 62, 54), (0, 34, 66), (0, -8, 76), (0, -33, 78), (0, -58, 70),
    (0, -88, 52), (0, -105, 36), (0, -118, 19), (0, -123, 2), (0, -123, -19), TORCULA,
)

# Bilateral Bouthillier ICA C1–C7 continuous master-spline segmentation + Willis branches.
ICA_SEGMENTS = [
    (
        "ICA C1 cervical",
        (2.40, 2.35, 2.32, 2.30),
        ((26.0, -7.5, -112.0), (26.0, -8.0, -96.0), (25.5, -10.5, -83.0), (25.5, -12.8, -73.5)),
    ),
    (
        "ICA C2 petrous",
        (2.30, 2.20, 2.10, 2.05),
        ((25.5, -12.8, -73.5), (25.0, -14.0, -56.0), (22.5, -10.5, -42.5), (18.0, -6.5, -38.0)),
    ),
    (
        "ICA C3 lacerum",
        (2.05, 2.00, 1.95),
        ((18.0, -6.5, -38.0), (16.0, -4.5, -33.5), (15.5, -2.5, -29.5)),
    ),
    (
        "ICA C4 cavernous",
        (1.95, 1.90, 1.85, 1.80),
        ((15.5, -2.5, -29.5), (15.2, 4.0, -27.5), (14.2, 9.5, -25.9), (13.6, 10.9, -24.0)),
    ),
    (
        "ICA C5 clinoid",
        (1.80, 1.75, 1.70),
        ((13.6, 10.9, -24.0), (13.4, 10.8, -21.8), (13.4, 9.5, -20.3)),
    ),
    (
        "ICA C6 ophthalmic",
        (1.70, 1.66, 1.63, 1.60),
        ((13.4, 9.5, -20.3), (13.5, 7.9, -19.4), (13.6, 6.3, -17.6), PCOM_ORIGIN),
    ),
    (
        "ICA C7 communicating",
        (1.60, 1.58, 1.56, 1.55),
        (PCOM_ORIGIN, ACHA_ORIGIN, (13.2, 5.7, -10.8), ICA_TIP),
    ),
]

ACA_SEGMENTS = [
    (
        "ACA A1",
        (1.25, 1.25, 1.15, 1.05, 1.00),
        ((13.1, 5.85, -9.6), ICA_TIP, (8.5, 11.2, -7.2), (4.2, 16.2, -5.0), ACOM),
    ),
    (
        "ACA A2",
        (1.00, 0.96, 0.88, 0.80),
        (ACOM, (2.2, 24.5, 0.5), (3.6, 32.5, 9.5), (4.0, 35.0, 20.0)),
    ),
    (
        "ACA A3 pericallosal",
        (0.80, 0.74, 0.62, 0.50, 0.34),
        ((4.0, 35.0, 20.0), (4.2, 28.5, 29.0), (5.0, 14.0, 35.0), (5.0, -8.0, 34.0), (5.0, -27.0, 31.0)),
    ),
]

WILLIS = {
    "Recurrent artery of Heubner": route(
        (.34, .32, .30, .28, .24),
        (1.55, 20.8, -1.8), (4.6, 19.4, -0.5), (9.0, 15.8, -2.2), (13.2, 11.4, -3.5), (16.2, 8.6, -2.0),
    ),
    "PComA": route((.85, .75, .7), (13.55, 5.25, -14.7), (13.2, -5.5, -15.0), PCA_JUNCTION),
    "Anterior choroidal artery": route(
        (.48, .44, .38, .31, .25),
        ACHA_ORIGIN, (15.0, -2.5, -14.2), (17.8, -9.5, -14.5), (20.5, -16.5, -14.0), (23.0, -22.5, -13.0),
    ),
    "Proximal intracranial ophthalmic artery": route(
        (.75, .75, .73, .70, .68, .65, .65),
        (13.55, 6.7, -18.0), (11.0, 7.2, -18.3), (9.9, 9.3, -18.9), (11.3, 12.0, -20.7),
        (12.6, 13.6, -19.8), (13.1, 15.0, -18.9), (13.3, 15.55, -18.45),
    ),
}

MCA_M1_RADII = (1.45, 1.50, 1.40, 1.25)
MCA_M1_POINTS = ((13.15, 6.2, -9.5), ICA_TIP, (22.0, 3.0, -9.0), (33.0, 0.0, -7.0))
MCA_SUP_M2_RADII = (1.02, 1.05, 0.93, 0.75)
MCA_SUP_M2_POINTS = ((32.25, 0.22, -7.14), (33.0, 0.0, -7.0), (38.0, -5.0, 0.0), (47.0, -9.0, 9.0))
MCA_INF_M2_RADII = (1.00, 1.01, 0.88, 0.73)
MCA_INF_M2_POINTS = ((32.25, 0.22, -7.14), (33.0, 0.0, -7.0), (40.0, -11.0, -5.0), (49.0, -20.0, 1.0))
MCA_LENTICULOSTRIATES = {
    "Medial lenticulostriate artery": route(
        (.32, .30, .27, .22),
        (19.5, 3.8, -8.9), (19.0, 4.0, -6.2), (17.5, 4.3, -2.8), (16.5, 4.8, 1.0),
    ),
    "Lateral lenticulostriate artery": route(
        (.38, .35, .31, .25),
        (25.5, 2.0, -8.5), (27.2, 1.6, -5.8), (26.2, 1.8, -1.5), (24.0, 2.5, 3.2),
    ),
}

# Hemisphere-specific M3->M4 junction points sit on the exterior pial/opercular surface
# so M4 cortical branches hug each hemisphere cleanly with zero cortex penetration.
MCA_DISTAL_LEFT = {
    "Left MCA M3 frontal opercular": route((.75, .61, .45), (-47, -9, 9), (-53, 2, 16), (-60.45, 13.89, 24.12)),
    "Left MCA M3 rolandic opercular": route((.68, .54, .42), (-47, -9, 9), (-56, -13, 17), (-66.91, -14.99, 26.56)),
    "Left MCA M3 temporal opercular": route((.73, .60, .40), (-49, -20, 1), (-58, -26, 3), (-69.04, -35.41, 4.49)),
    "Left MCA M3 parietal opercular": route((.60, .53, .34), (-49, -20, 1), (-57, -31, 11), (-66.75, -41.07, 20.37)),
    "Left MCA M4 frontal cortical": route((.45, .39, .32, .25), (-60.45, 13.89, 24.12), (-58.13, 17.11, 27.05), (-50.46, 26.0, 34.98), (-41.0, 34.32, 41.01)),
    "Left MCA M4 rolandic cortical": route((.42, .36, .30, .24), (-66.91, -14.99, 26.56), (-65.5, -15.54, 33.36), (-61.71, -16.5, 42.96), (-54.88, -15.9, 55.72)),
    "Left MCA M4 temporal cortical": route((.40, .34, .29, .24), (-69.04, -35.41, 4.49), (-68.42, -41.39, 2.93), (-67.58, -48.5, 0.88), (-64.95, -54.59, -1.56)),
    "Left MCA M4 parietal cortical": route((.36, .32, .28, .23), (-66.75, -41.07, 20.37), (-64.74, -46.58, 26.4), (-60.56, -53.45, 34.19), (-54.34, -59.44, 41.83)),
}

MCA_DISTAL_RIGHT = {
    "Right MCA M3 frontal opercular": route((.75, .61, .45), (47, -9, 9), (53, 2, 16), (62.51, 14.24, 23.78)),
    "Right MCA M3 rolandic opercular": route((.68, .54, .42), (47, -9, 9), (56, -13, 17), (68.28, -14.89, 26.9)),
    "Right MCA M3 temporal opercular": route((.73, .60, .40), (49, -20, 1), (58, -26, 3), (70.39, -35.57, 4.62)),
    "Right MCA M3 parietal opercular": route((.60, .53, .34), (49, -20, 1), (57, -31, 11), (67.99, -41.49, 20.5)),
    "Right MCA M4 frontal cortical": route((.45, .39, .32, .25), (62.51, 14.24, 23.78), (60.01, 18.01, 27.67), (52.13, 26.85, 35.67), (41.59, 34.74, 41.51)),
    "Right MCA M4 rolandic cortical": route((.42, .36, .30, .24), (68.28, -14.89, 26.9), (66.77, -15.48, 33.66), (63.01, -16.11, 43.6), (55.87, -16.31, 56.1)),
    "Right MCA M4 temporal cortical": route((.40, .34, .29, .24), (70.39, -35.57, 4.62), (69.73, -41.57, 3.01), (68.05, -48.53, 0.95), (64.62, -54.43, -1.49)),
    "Right MCA M4 parietal cortical": route((.36, .32, .28, .23), (67.99, -41.49, 20.5), (64.71, -46.59, 26.39), (59.99, -53.14, 34.0), (54.04, -59.33, 41.66)),
}

POSTERIOR = {
    "PICA": route((.92, .86, .75, .65, .52, .38),
                  (13.5, -23.0, -53.5), (16.5, -31.0, -58.0), (15.0, -42.0, -67.0),
                  (12.0, -53.0, -68.5), (16.0, -64.0, -65.5), (25.0, -72.0, -62.5)),
    "AICA": route((.85, .74, .61, .50, .42),
                  (0.0, -9.2, -35.0), (9.5, -10.5, -36.0), (18.5, -17.0, -39.2),
                  (27.5, -21.2, -40.5), (36.5, -23.5, -40.8)),
    "SCA": route((.99, .85, .72, .60, .51),
                 (0.0, -9.4, -20.0), (11.0, -10.5, -19.5), (19.0, -17.5, -18.5),
                 (22.0, -29.0, -16.5), (27.0, -45.0, -13.5)),
    "PCA P1": route((1.38, 1.28, 1.16), BASILAR_TIP, (6.0, -13.2, -14.2), PCA_JUNCTION),
    "PCA P2": route((1.16, 1.05, .91, .73, .56),
                    PCA_JUNCTION, (18.5, -18.0, -16.2), (23.0, -27.0, -14.8), (23.0, -37.0, -10.5), (21.0, -50.0, -6.0)),
    "Paramedian pontine artery, cisternal segment": route(
        (.25, .24, .20, .16),
        (.78, -9.39, -27), (1.3, -9.62, -27.2), (2, -10.3, -27.5), (2.2, -10.95, -27.6),
    ),
}

# Each side follows the lumen of its own BodyParts3D transverse foramina and
# crosses the groove over the atlas before turning through the premedullary cistern.
VERTEBRAL_RADII = (.95, 1.14, 1.12, 1.06, 1.06, 1.06, 1.17, 1.32, 1.21, 1.1, 1.05,
                   1.02, 1., .97, 1.03, 1.16, 1.35, 1.4, 1.42, 1.50, 1.48, 1.38)
VERTEBRAL_PATHS = {
    "Right Vertebral V3 to V4": [
        (27.2, -24.8, -127), (29, -25.4, -124), (29, -25.4, -120), (32, -25.4, -117),
        (33.8, -25.4, -115), (33.8, -25.4, -112), (35.6, -25.4, -109), (38, -25.4, -105),
        (38, -27.2, -101), (37.4, -32.6, -97), (33.8, -38, -95), (30.2, -41, -94),
        (26, -42.8, -93), (22.4, -44, -92), (20.6, -45.2, -91), (17.6, -47, -89),
        (14, -46.4, -86), (10.4, -43.4, -80), (11.5, -34.5, -67.0), (13.8, -22.5, -53.0),
        (8.0, -14.5, -45.5), (0.0, -12.0, -43.0),
    ],
    "Left Vertebral V3 to V4": [
        (-30.8, -26, -127), (-29.6, -26, -124), (-29.6, -26, -120), (-30.2, -26, -117),
        (-30.8, -26, -115), (-33.2, -25.4, -112), (-35.6, -25.4, -109), (-38, -25.4, -105),
        (-38, -27.2, -101), (-36.8, -32.6, -97), (-33.2, -37.4, -95), (-29.6, -41, -94),
        (-25.4, -43.4, -93), (-22.4, -43.4, -92), (-21.2, -44, -91), (-18.2, -46.4, -89),
        (-14, -46.4, -86), (-10.4, -43.4, -80), (-11.5, -34.5, -67.0), (-13.8, -22.5, -53.0),
        (-8.0, -14.5, -45.5), (0.0, -12.0, -43.0),
    ],
}

DURAL = {
    "Transverse sinus": route((3.45, 3.45, 3.3, 3.2, 2.9), *TRANSVERSE_PATH, aspect=.78),
    "Sigmoid sinus": route((2.9, 2.85, 2.8, 2.5, 2.25),
                           TRANSVERSE_SIGMOID, PETROSAL_SIGMOID, (62, -52, -51), (48, -43, -58), JUGULAR),
    "Cavernous sinus": route((2.0, 2.7, 2.7, 2.1),
                             (14, 19, -24), (16, 7, -24), (16, -4, -25), (17, -12, -27), aspect=1.35),
    "Vein of Labbe": route((1.1, 1.35, 1.5, 1.6),
                          (71, -26, 3), (72, -39, -10), (67, -56, -29), TRANSVERSE_SIGMOID),
    "Superior petrosal sinus": route((1.1, 1.13, 1.16, 1.2, 1.28, 1.4, 1.45),
                                    (15.4, -12.0, -27.6), (18.2, -16.0, -29.8), (24.4, -23.2, -30.7),
                                    (30.2, -26.2, -31.2), (40.0, -32.0, -34.0), (54.0, -39.0, -36.0), PETROSAL_SIGMOID),
    "Dandy vein": route((.65, .85, 1.05), (24.0, -25.2, -28.0), (27.5, -25.5, -28.5), (30.0, -26.0, -29.0)),
}

PARASAGITTAL_VEINS = {
    "Right Parietal parasagittal bridging vein": route(
        (.33, .34, .38, .44, .50, .55),
        (14, -36, 80.73), (12, -36, 80.82), (10, -35.5, 80.45),
        (8, -35.3, 79.85), (5, -34.7, 79.35), (1.9, -34, 78.6),
    ),
    "Left Parietal parasagittal bridging vein": route(
        (.33, .34, .38, .44, .50, .55),
        (-14, -36, 79.05), (-12, -36, 80.00), (-10, -35.5, 79.75),
        (-8, -35.3, 79.25), (-5, -34.7, 79.05), (-1.9, -34, 78.6),
    ),
}

OLFACTORY = {
    "Right Olfactory bulb": route(
        (.28, 1.05, 1.30, .94, .60),
        (8, 46, -28.2), (8, 44, -28.4), (8, 41, -28.5), (8, 38.3, -28.3), (8, 37, -27.9),
        aspect=.8,
    ),
    "Left Olfactory bulb": route(
        (.28, 1.05, 1.30, .94, .60),
        (-10, 46, -28.2), (-10, 44, -28.4), (-10, 41, -28.5), (-10, 38.3, -28.3), (-10, 37, -27.9),
        aspect=.8,
    ),
    "Right Olfactory tract": route(
        (.60, .72, .70, .68, .62, .55, .35),
        (8, 37, -27.9), (8.3, 33, -26.55), (8.7, 28, -26.2), (9, 24, -26),
        (9.4, 20, -24.7), (10.1, 16, -22.5), (11, 12, -19),
        aspect=.8,
    ),
    "Left Olfactory tract": route(
        (.60, .72, .70, .68, .62, .55, .35),
        (-10, 37, -27.9), (-10.4, 33, -26.4), (-10.5, 28, -25.6), (-11, 24, -24),
        (-11.9, 20, -21.7), (-13.4, 16, -21.3), (-14.2, 12, -18.9),
        aspect=.8,
    ),
}

DEEP_VEINS = {
    "Internal cerebral vein": route((.9, 1.0, 1.2, 1.25), (4, 0, 12), (5, -14, 14), (4, -29, 11.5), GALEN_ORIGIN),
    "Basal vein of Rosenthal": route((.88, 1, 1.05, 1.2, 1.2),
                                     (19, 2, -6), (20, -11, -8), (23, -24, -7), (16, -34, 1.0), GALEN_BASAL_ENTRY),
}

OPTIC = {
    "CN II optic nerve": route((1.8, 1.7, 1.6, 1.65), (29, 47, -21), (22, 32, -20), (15, 19, -16), (4, 10, -13)),
    "Optic tract": route((1.65, 1.52, 1.38, 1.16), (4, 10, -13), (11.0, 2.0, -10.0), (17.5, -7.0, -9.0), (25, -23, -8)),
}

# Bilateral brainstem-origin cranial nerves: proximal caps anchor 0.85 mm inside brainstem exit zones
# so cranial nerves emerge seamlessly from the brainstem parenchyma without floating gaps.
OCULAR = {
    "Right CN III oculomotor": route(
        (1.03, .98, .89, .78, .62),
        (4.2, -18.2, -19.32), (4.92, -16.0, -17.5), (9.5, -11.0, -16.8), (16.0, 3.0, -19.5), SOF_OCULAR,
    ),
    "Left CN III oculomotor": route(
        (1.03, .98, .89, .78, .62),
        (-4.2, -18.2, -19.32), (-4.92, -16.0, -17.5), (-9.5, -11.0, -16.8), (-16.0, 3.0, -19.5), (-SOF_OCULAR[0], SOF_OCULAR[1], SOF_OCULAR[2]),
    ),
    "Right CN IV trochlear": route(
        (.45, .46, .48, .44, .40, .37),
        (4.55, -39.03, -6.58), (6.27, -40.36, -5.13), (16.0, -35.0, -6.5), (19.0, -21.0, -14.0), (17.5, -6.0, -19.5), (27.0, 31.0, -21.0),
    ),
    "Left CN IV trochlear": route(
        (.45, .46, .48, .44, .40, .37),
        (-4.6, -38.85, -6.53), (-6.3, -40.19, -5.06), (-16.0, -35.0, -6.5), (-19.0, -21.0, -14.0), (-17.5, -6.0, -19.5), (-27.0, 31.0, -21.0),
    ),
    "Right CN VI abducens": route(
        (.54, .55, .57, .50, .44),
        (4.35, -15.13, -40.16), (4.99, -12.49, -39.94), (8.5, -9.0, -33.0), (14.5, -6.5, -26.0), (27.0, 31.0, -23.0),
    ),
    "Left CN VI abducens": route(
        (.54, .55, .57, .50, .44),
        (-4.5, -15.11, -40.17), (-5.01, -12.45, -39.94), (-8.5, -9.0, -33.0), (-14.5, -6.5, -26.0), (-27.0, 31.0, -23.0),
    ),
}

TRIGEMINAL_ROOTS = {
    "Right CN V root and Meckel cave": route(
        (1.85, 1.52, 2.02, 2.28, 2.50, 2.65),
        (17.39, -20.83, -29.01), (21.50, -19.90, -35.60), (22.60, -17.60, -37.50),
        (24.00, -15.20, -38.10), (25.80, -12.40, -38.70), (27.50, -10.00, -39.20), aspect=.62,
    ),
    "Left CN V root and Meckel cave": route(
        (1.85, 1.68, 2.05, 2.30, 2.52, 2.65),
        (-15.80, -19.36, -29.32), (-20.00, -19.60, -34.40), (-22.00, -17.80, -36.90),
        (-23.80, -15.60, -37.90), (-25.80, -12.60, -38.70), (-27.50, -10.00, -39.20), aspect=.62,
    ),
}
TRIGEMINAL_DIVISIONS = {
    "CN V1 ophthalmic": route(
        (1.22, 1.14, 1.06, 1.00, 0.96, 0.92, 0.88),
        (27.5, -10.0, -39.2), (25.0, -3.0, -42.2), (23.5, 5.0, -44.2), (24.0, 14.0, -43.2),
        (26.2, 22.0, -33.5), (27.2, 26.5, -25.4), (SOF_V1[0], SOF_V1[1], SOF_V1[2] - 1.2),
    ),
    "CN V2 maxillary": route(
        (1.32, 1.24, 1.15, 1.05),
        (27.5, -10.0, -39.2), (28.0, -2.5, -44.2), (28.5, 5.5, -47.2), (29.0, 13.0, -47.0),
    ),
    "CN V3 mandibular": route(
        (1.52, 1.40, 1.18),
        (27.5, -10.0, -39.2), (30.8, -8.8, -43.5), (33.8, -7.2, -47.8),
    ),
}

CPA = {
    "Right CN VII facial": route(
        (.70, .72, .75, .68, .67),
        (18.48, -25.02, -37.81), (20.9, -23.69, -38.3), (28.0, -24.5, -38.5), (36.0, -26.5, -38.0), IAC,
    ),
    "Left CN VII facial": route(
        (.70, .72, .75, .68, .67),
        (-17.94, -25.49, -37.9), (-20.37, -24.12, -38.18), (-28.0, -24.5, -38.5), (-36.0, -26.5, -38.0), (-IAC[0], IAC[1], IAC[2]),
    ),
    "Right CN VIII vestibulocochlear": route(
        (1.18, 1.22, 1.25, 1.22, 1.05),
        (19.57, -26.56, -38.23), (22.01, -25.6, -39.25), (29.5, -26.2, -39.5), (37.0, -27.8, -38.8), (43.0, -29.2, -38.5),
    ),
    "Left CN VIII vestibulocochlear": route(
        (1.18, 1.22, 1.25, 1.22, 1.05),
        (-18.92, -26.83, -37.99), (-21.35, -25.85, -39.02), (-29.5, -26.2, -39.5), (-37.0, -27.8, -38.8), (-43.0, -29.2, -38.5),
    ),
}

LOWER = {
    "Right CN IX glossopharyngeal": route(
        (.65, .72, .82, .74, .68),
        (13.5, -24.39, -43.05), (15.51, -24.18, -45.03), (19.0, -26.2, -50.0), (21.2, -28.4, -55.5), JUGULAR_PARS_NERVOSA,
    ),
    "Left CN IX glossopharyngeal": route(
        (.65, .72, .82, .74, .68),
        (-13.02, -24.45, -42.52), (-15.02, -24.27, -44.52), (-19.0, -26.2, -50.0), (-21.2, -28.4, -55.5),
        (-JUGULAR_PARS_NERVOSA[0], JUGULAR_PARS_NERVOSA[1], JUGULAR_PARS_NERVOSA[2]),
    ),
    "Right CN X vagus": route(
        (.71, .82, .96, .92, .83),
        (11.93, -25.08, -45.47), (13.81, -25.19, -47.59), (19.5, -28.0, -53.5), (23.5, -31.0, -58.5), (26.0, -33.0, -64.0),
    ),
    "Left CN X vagus": route(
        (.71, .82, .96, .92, .83),
        (-10.92, -25.33, -45.43), (-13.04, -25.26, -47.31), (-19.5, -28.0, -53.5), (-23.5, -31.0, -58.5), (-26.0, -33.0, -64.0),
    ),
    "Right CN XI accessory": route(
        (.55, .62, .70, .73, .67, .57),
        (6.16, -41.34, -79.54), (8.65, -40.65, -78.66), (11.5, -36.5, -68.0), (15.5, -33.0, -59.0), (21.5, -33.0, -61.0), (27.0, -34.0, -64.0),
    ),
    "Left CN XI accessory": route(
        (.55, .62, .70, .73, .67, .57),
        (-5.09, -41.76, -79.6), (-7.55, -40.86, -78.75), (-11.5, -36.5, -68.0), (-15.5, -33.0, -59.0), (-21.5, -33.0, -61.0), (-27.0, -34.0, -64.0),
    ),
    "Right CN XII hypoglossal": route(
        (.68, .76, .86, .83, .74),
        (6.68, -22.42, -47.82), (8.06, -21.79, -50.19), (12.0, -24.0, -56.0), (16.0, -27.5, -61.0), (19.0, -31.0, -65.0),
    ),
    "Left CN XII hypoglossal": route(
        (.68, .76, .86, .83, .74),
        (-6.82, -23.47, -47.82), (-7.82, -22.43, -50.23), (-12.0, -24.0, -56.0), (-16.0, -27.5, -61.0), (-19.0, -31.0, -65.0),
    ),
}


def neurovascular():
    return {
        "arteries_willis_anterior": {
            **bilateral_segmented(ICA_SEGMENTS, sides=16),
            **bilateral_segmented(ACA_SEGMENTS, sides=16),
            **bilateral(WILLIS),
            "AComA": tube([(-ACOM[0], *ACOM[1:]), ACOM], .85),
        },
        "arteries_mca_left": _mca_meshes("Left", MCA_DISTAL_LEFT),
        "arteries_mca_right": _mca_meshes("Right", MCA_DISTAL_RIGHT),
        "arteries_posterior": {
            **bilateral(POSTERIOR),
            **{name: tube(points, VERTEBRAL_RADII) for name, points in VERTEBRAL_PATHS.items()},
            "Basilar artery": tube([(0.0, -12.0, -43.0), (0.0, -9.2, -35.0), (0.0, -8.2, -27.0),
                                    (0.0, -9.4, -20.0), BASILAR_TIP], (1.75, 1.72, 1.61, 1.50, 1.38)),
        },
        "veins_dural_sinuses": {
            **bilateral(DURAL),
            **path_meshes(PARASAGITTAL_VEINS),
            **path_meshes({
                "Superior sagittal sinus": route((1.65, 2.1, 2.8, 3.1, 3.2, 3.25, 3.3, 3.35, 3.4, 3.4, 3.45, 3.45),
                                                *SAGITTAL_PATH, aspect=.78),
                "Torcula": route(3.6, (0, -118, -34), TORCULA, (0, -116, -38)),
                "Straight sinus": route((1.65, 1.8, 1.9, 2.0, 2.05, 2.15, 2.35), *STRAIGHT_PATH),
            }),
        },
        "veins_deep_galen": {
            **bilateral(DEEP_VEINS),
            "Vein of Galen": tube([GALEN_ORIGIN, (0, -38, 7), GALEN], (1.25, 1.4, 1.65)),
        },
        "cn1_olfactory": path_meshes(OLFACTORY),
        "cn2_optic": {
            **bilateral(OPTIC),
            "Optic chiasm": tube([(-4, 10, -13), (0, 9, -13), (4, 10, -13)], 1.65),
        },
        "cn3_4_6_ocular": path_meshes(OCULAR),
        "cn5_trigeminal": {**path_meshes(TRIGEMINAL_ROOTS), **bilateral(TRIGEMINAL_DIVISIONS)},
        "cn7_8_cpa": path_meshes(CPA),
        "cn9_12_lower": path_meshes(LOWER),
    }
