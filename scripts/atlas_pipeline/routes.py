"""Named vessel and nerve centerlines for the educational RAS model.

Coordinates are representative landmarks for a typical branching pattern.
They are authored paths, without individual vascular or nerve segmentation.
"""

from geometry import tube


def route(radii, *points, aspect=1):
    return points, radii, aspect


ICA_TIP = (13, 6, -9)
PCOM_ORIGIN = (14, 1, -15)
PCA_JUNCTION = (12, -14, -13)
BASILAR_TIP = (0.0, -14.5, -15.5)
ACOM = (1.5, 19, -3)
TORCULA = (0, -117, -37)
GALEN = (0, -41, 5)
SOF = (27, 31, -22)
IAC = (43.0, -28.0, -37.5)
JUGULAR = (25, -33, -62)
TRANSVERSE_SIGMOID = (66, -67, -43)
PETROSAL_SIGMOID = (63, -58, -47)
TRANSVERSE_PATH = (TORCULA, (28, -118, -39), (42, -103, -40), (52, -88, -40), TRANSVERSE_SIGMOID)
STRAIGHT_PATH = (GALEN, (0, -51, 6), (0, -61, 5), (0, -70, -3), (0, -76, -6),
                 (0, -84, -16), TORCULA)
SAGITTAL_PATH = (
    (0, 71, 25), (0, 62, 54), (0, 34, 66), (0, -8, 76), (0, -33, 78), (0, -58, 70),
    (0, -88, 52), (0, -105, 36), (0, -118, 19), (0, -123, 2), (0, -123, -19), TORCULA,
)

WILLIS = {
    "ICA cavernous, clinoid and supraclinoid": route(
        (2.1, 2.1, 1.9, 1.9, 1.7, 1.6, 1.55),
        (18, -10, -38), (17, -8, -29), (16, 3, -26), (13, 10, -23),
        (13, 8, -19), PCOM_ORIGIN, ICA_TIP),
    "ACA A1": route((1.25, 1.15, 1.0), ICA_TIP, (8, 11, -7), ACOM),
    "ACA A2": route((1.0, .95, .85, .8), ACOM, (3, 28, 3), (4, 34, 11), (4, 35, 20)),
    "ACA A3 pericallosal": route((.8, .75, .6, .5, .32),
                                (4, 35, 20), (4, 28, 29), (5, 14, 35), (5, -8, 34), (5, -27, 31)),
    "PComA": route((.85, .75, .7), PCOM_ORIGIN, (13, -7, -14), PCA_JUNCTION),
    "Proximal intracranial ophthalmic artery": route(
        (.75, .75, .73, .70, .68, .65, .65),
        (13, 8, -19), (12.4, 9, -19.4), (12.1, 10, -19.6), (12.1, 12, -19.4),
        (12.4, 13.5, -19.1), (13, 15, -18.5), (13.3, 15.55, -18.45),
    ),
}

MCA = {
    "MCA M1": route((1.5, 1.4, 1.25), ICA_TIP, (22, 3, -9), (33, 0, -7)),
    "MCA superior M2": route((1.05, .93, .75), (33, 0, -7), (38, -5, 0), (47, -9, 9)),
    "MCA inferior M2": route((1.01, .88, .73), (33, 0, -7), (40, -11, -5), (49, -20, 1)),
    "MCA M3 frontal opercular": route((.75, .61, .45), (47, -9, 9), (51, 0, 14), (56, 12, 23)),
    "MCA M3 rolandic opercular": route((.68, .54, .42), (47, -9, 9), (55, -13, 15), (61, -15, 25)),
    "MCA M3 temporal opercular": route((.73, .60, .40), (49, -20, 1), (55, -23, 1), (63, -33, 5)),
    "MCA M3 parietal opercular": route((.60, .53, .34), (49, -20, 1), (55, -30, 9), (60, -39, 18)),
}

POSTERIOR = {
    "PICA": route((.92, .86, .75, .65, .52, .38),
                  (13.5, -23.0, -53.5), (16.5, -31.0, -58.0), (15.0, -42.0, -67.0),
                  (12.0, -53.0, -68.5), (16.0, -64.0, -65.5), (25.0, -72.0, -62.5)),
    "AICA": route((.85, .74, .61, .50, .42),
                  (0.0, -9.2, -35.0), (11.5, -9.5, -35.5), (21.5, -15.5, -36.8),
                  (29.5, -24.5, -37.5), (38.0, -26.5, -37.8)),
    "SCA": route((.99, .85, .72, .60, .51),
                 (0.0, -9.4, -20.0), (11.0, -10.5, -19.5), (19.0, -17.5, -18.5),
                 (22.0, -29.0, -16.5), (27.0, -45.0, -13.5)),
    "PCA P1": route((1.38, 1.28, 1.16), BASILAR_TIP, (6.0, -13.2, -14.0), PCA_JUNCTION),
    "PCA P2": route((1.16, 1.05, .91, .73, .56),
                    PCA_JUNCTION, (19, -18, -14), (23, -27, -12), (23, -37, -9), (21, -50, -6)),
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
                                    (15.4, -12, -27.6), (17, -15, -32), (22, -21, -35),
                                    (30, -26, -29), (40, -32, -34), (54, -39, -36), PETROSAL_SIGMOID),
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
    "Internal cerebral vein": route((.9, 1.0, 1.2, 1.25), (4, 0, 12), (5, -14, 14), (5, -30, 12), GALEN),
    "Basal vein of Rosenthal": route((.88, 1, 1.05, 1.2, 1.2),
                                    (19, 2, -6), (20, -11, -8), (23, -24, -7), (18, -35, -1), GALEN),
}

OPTIC = {
    "CN II optic nerve": route((1.8, 1.7, 1.6, 1.65), (29, 47, -21), (22, 32, -20), (15, 19, -16), (4, 10, -13)),
    "Optic tract": route((1.65, 1.45, 1.16), (4, 10, -13), (16, -6, -13), (25, -23, -8)),
}

OCULAR = {
    "CN III oculomotor": route((1.03, .89, .78, .62),
                               (4.2, -16.2, -16.5), (9.5, -10.5, -20.5), (16.0, 3.0, -22.0), SOF),
    "CN IV trochlear": route((.45, .48, .44, .40, .37),
                             (5.0, -43.0, -3.5), (16.0, -35.0, -6.5), (19.0, -21.0, -14.0), (17.5, -6.0, -19.5), (27.0, 31.0, -21.0)),
    "CN VI abducens": route((.54, .57, .50, .44),
                            (4.5, -12.8, -41.0), (8.5, -9.0, -33.0), (14.5, -6.5, -26.0), (27.0, 31.0, -23.0)),
}

TRIGEMINAL = {
    "CN V root and Meckel cave": route((1.9, 2.3, 3.05, 3.1),
                                       (20.5, -18.5, -29.0), (23.0, -14.5, -28.8), (25.0, -11.0, -28.4), (26.0, -9.0, -28.0), aspect=.72),
    "CN V1 ophthalmic": route((1.35, 1.15, .92), (26, -9, -28), (23, 3, -25), SOF),
    "CN V2 maxillary": route((1.42, 1.3, 1.1), (26, -9, -28), (27, 1, -31), (29, 13, -35)),
    "CN V3 mandibular": route((1.61, 1.48, 1.22), (26, -9, -28), (31, -8, -34), (34, -7, -45)),
}

CPA = {
    "CN VII facial": route((.71, .75, .68, .67), (21.0, -22.5, -39.0), (28.0, -24.5, -38.5), (36.0, -26.5, -38.0), IAC),
    "CN VIII vestibulocochlear": route((1.22, 1.25, 1.22, 1.05), (22.5, -24.5, -40.2), (29.5, -26.2, -39.5), (37.0, -27.8, -38.8), (43.0, -29.2, -38.5)),
}

LOWER = {
    "CN IX glossopharyngeal": route((.65, .82, .74, .68), (16.0, -23.5, -45.5), (20.5, -26.5, -50.0), (23.5, -30.0, -56.0), JUGULAR),
    "CN X vagus": route((.71, .96, .92, .83), (14.5, -24.5, -48.5), (19.5, -28.0, -53.5), (23.5, -31.0, -58.5), (26.0, -33.0, -64.0)),
    "CN XI accessory": route((.55, .70, .73, .67, .57),
                              (10.5, -40.5, -80.0), (11.5, -36.5, -68.0), (15.5, -33.0, -59.0), (21.5, -33.0, -61.0), (27.0, -34.0, -64.0)),
    "CN XII hypoglossal": route((.68, .86, .83, .74), (8.0, -21.0, -51.0), (12.0, -24.0, -56.0), (16.0, -27.5, -61.0), (19.0, -31.0, -65.0)),
}


def path_meshes(routes, side=None):
    sign = -1 if side == "left" else 1
    prefix = f"{side.title()} " if side else ""
    return {
        prefix + name: tube([(sign * x, y, z) for x, y, z in points], radii, aspect=aspect)
        for name, (points, radii, aspect) in routes.items()
    }


def bilateral(routes):
    return {**path_meshes(routes, "left"), **path_meshes(routes, "right")}


def neurovascular():
    return {
        "arteries_willis_anterior": {
            **bilateral(WILLIS),
            "AComA": tube([(-ACOM[0], *ACOM[1:]), ACOM], .85),
        },
        "arteries_mca_left": path_meshes(MCA, "left"),
        "arteries_mca_right": path_meshes(MCA, "right"),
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
            "Vein of Galen": tube([(0, -35, 9), (0, -38, 7), GALEN], (1.25, 1.4, 1.65)),
        },
        "cn1_olfactory": path_meshes(OLFACTORY),
        "cn2_optic": {
            **bilateral(OPTIC),
            "Optic chiasm": tube([(-4, 10, -13), (0, 9, -13), (4, 10, -13)], 1.65),
        },
        "cn3_4_6_ocular": bilateral(OCULAR),
        "cn5_trigeminal": bilateral(TRIGEMINAL),
        "cn7_8_cpa": bilateral(CPA),
        "cn9_12_lower": bilateral(LOWER),
    }
