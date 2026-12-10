"""Shared atlas geometry conventions and manifest requirements."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ATLAS = ROOT / "public" / "assets" / "atlas"
CACHE = ROOT / ".cache" / "atlas_pipeline"
PROXY = "http://127.0.0.1:7890"
MAX_BYTES = 14_000_000

BRAIN_MIN = (-75, -105, -60)
BRAIN_MAX = (75, 75, 85)
OUTER_MIN = (-135, -160, -210)
OUTER_MAX = (135, 160, 120)
COORDINATES = "MNI152 RAS+ mm"
# The orientation has determinant +1; the positive uniform scale is 0.01.
RAS_TO_THREE = ((-.01, 0, 0, 0), (0, 0, .01, 0), (0, .01, 0, 0), (0, 0, 0, 1))
FSAVERAGE_SOURCE = "fsaverage5_mni152"
FSAVERAGE_LICENSE = "BSD-3-Clause (nilearn / FreeSurfer fsaverage5)"
FSL_LICENSE = "CC BY-SA 4.0"
BODY_PARTS_SOURCE = "BodyParts3D_3.0_MNI152_aligned"
BODY_PARTS_LICENSE = "CC-BY-SA 2.1 Japan (BodyParts3D, © DBCLS)"
# Fitted to the fsaverage5 pial meshes with calvarial and cranial-floor
# clearance constraints. The native STL axes are left, posterior, superior.
BODY_PARTS_TO_RAS = (
    (-1.31024151, 0, 0, -0.6523718015),
    (0, -1.30650343, 0, -135.91248129),
    (0, 0, 1.21133246, -1897.49633789),
    (0, 0, 0, 1),
)
BODY_PARTS_FACES = {
    "skull_vault": (26_000, 34_000),
    "skull_base": (24_000, 34_000),
    "cervical_spine": (14_000, 20_000),
    "skin_head_neck": (18_000, 24_000),
}

STYLES = {
    "cortex_left": ("cortex", "#D9B3A6", 0.45),
    "cortex_right": ("cortex", "#D9B3A6", 0.45),
    "ventricles": ("deep", "#7FA7C9", 0.60),
    "basal_ganglia_left": ("deep", "#C7A27C", 1.0),
    "basal_ganglia_right": ("deep", "#C7A27C", 1.0),
    "thalamus_left": ("deep", "#A9B48F", 1.0),
    "thalamus_right": ("deep", "#A9B48F", 1.0),
    "hippocampus_left": ("deep", "#C79AA8", 1.0),
    "hippocampus_right": ("deep", "#C79AA8", 1.0),
    "corpus_callosum": ("deep", "#D9C7B8", 1.0),
    "brainstem": ("posterior_fossa", "#CDB0A3", 1.0),
    "cerebellum": ("posterior_fossa", "#BFA096", 1.0),
    "pituitary_sella": ("deep", "#D9C7B8", 1.0),
    "pineal": ("deep", "#D9C7B8", 1.0),
    "dura_falx_tentorium": ("dura", "#9C8F86", 0.25),
    "skull_vault": ("skull", "#A89A82", 0.18),
    "skull_base": ("skull", "#96876F", 0.35),
    "cervical_spine": ("cervical_spine", "#A4967E", 0.90),
    "skin_head_neck": ("skin", "#D5B5A0", 0.30),
    "arteries_willis_anterior": ("arteries", "#C8302E", 1.0),
    "arteries_mca_left": ("arteries", "#C8302E", 1.0),
    "arteries_mca_right": ("arteries", "#C8302E", 1.0),
    "arteries_posterior": ("arteries", "#C8302E", 1.0),
    "veins_dural_sinuses": ("veins", "#3B5BA9", 1.0),
    "veins_deep_galen": ("veins", "#3B5BA9", 1.0),
    "cn1_olfactory": ("cranial_nerves", "#F1E4B8", 1.0),
    "cn2_optic": ("cranial_nerves", "#F1E4B8", 1.0),
    "cn3_4_6_ocular": ("cranial_nerves", "#F1E4B8", 1.0),
    "cn5_trigeminal": ("cranial_nerves", "#F1E4B8", 1.0),
    "cn7_8_cpa": ("cranial_nerves", "#F1E4B8", 1.0),
    "cn9_12_lower": ("cranial_nerves", "#F1E4B8", 1.0),
}

VERTEX_AO = {
    "skull_vault": (0.48, (0.84, 0.77, 0.68)),
    "skull_base": (0.48, (0.84, 0.77, 0.68)),
    "cervical_spine": (0.48, (0.84, 0.77, 0.68)),
    "skin_head_neck": (0.28, (0.92, 0.84, 0.78)),
    "cortex_left": (0.18, (1.0, 1.0, 1.0)),
    "cortex_right": (0.18, (1.0, 1.0, 1.0)),
}

REFERENCES = {
    "fsaverage": "https://nilearn.github.io/stable/modules/generated/nilearn.datasets.fetch_surf_fsaverage.html",
    "fsaverageDatasetLicense": "https://nilearn.github.io/dev/modules/description/fsaverage5.html#license",
    "registration": "https://surfer.nmr.mgh.harvard.edu/fswiki/CoordinateSystems",
    "freesurferTerms": "https://surfer.nmr.mgh.harvard.edu/registration.html",
    "fslTerms": "https://fsl.fmrib.ox.ac.uk/fsl/docs/license.html",
    "fslLicense": "https://creativecommons.org/licenses/by-sa/4.0/",
    "harvardOxford": "https://nilearn.github.io/stable/modules/generated/nilearn.datasets.fetch_atlas_harvard_oxford.html",
    "diedrichsen": "https://doi.org/10.1016/j.neuroimage.2009.01.045",
    "skullBase": "https://pmc.ncbi.nlm.nih.gov/articles/PMC6170943/",
    "foramina": "https://pmc.ncbi.nlm.nih.gov/articles/PMC3698894/",
    "sylvianFissure": "https://www.ncbi.nlm.nih.gov/books/NBK574552/",
}
