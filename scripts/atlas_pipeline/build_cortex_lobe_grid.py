"""Generate a compact 3D MNI152 RAS+ cortical lobe lookup grid for runtime splitting.

Reads the unmodified template meshes (`cortex_left.glb`, `cortex_right.glb`) and
Harvard–Oxford 1mm cortical probability map (`.cache/atlas_pipeline/nilearn/...`)
and emits `src/data/cortexLobeGrid.ts`. Because lookup uses 3D RAS coordinates rather
than face indices, it stays invariant under Meshopt vertex/face reordering and
quantization during production builds.
"""

from collections import deque
from pathlib import Path
import sys

import nibabel as nib
import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import load_ras_meshes  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
ATLAS = ROOT / "public" / "assets" / "atlas"
HO_PROB = (
    ROOT
    / ".cache"
    / "atlas_pipeline"
    / "nilearn"
    / "fsl"
    / "data"
    / "atlases"
    / "HarvardOxford"
    / "HarvardOxford-cort-prob-1mm.nii.gz"
)
OUT_TS = ROOT / "src" / "data" / "cortexLobeGrid.ts"

# 0: frontal, 1: parietal, 2: temporal, 3: occipital, 4: insular, 5: limbic
LOBE_KEYS = ("frontal", "parietal", "temporal", "occipital", "insular", "limbic")
HO_CHANNEL_TO_LOBE = {
    # Frontal: Frontal Pole, SFG, MFG, IFG pars tri/operc, Precentral, Medial Frontal, SMA, Subcallosal, Paracingulate, Orbital, Frontal Operculum
    0: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 24: 0, 25: 0, 26: 0, 27: 0, 32: 0, 40: 0,
    # Parietal: Postcentral, SPL, SMG ant/post, Angular, Precuneous, Central Opercular, Parietal Operculum
    16: 1, 17: 1, 18: 1, 19: 1, 20: 1, 30: 1, 41: 1, 42: 1,
    # Temporal: Temporal Pole, STG ant/post, MTG ant/post/to, ITG ant/post/to, Temporal Fusiform ant/post/to, Planum Polare, Heschl, Planum Temporale
    7: 2, 8: 2, 9: 2, 10: 2, 11: 2, 12: 2, 13: 2, 14: 2, 15: 2, 36: 2, 37: 2, 38: 2, 43: 2, 44: 2, 45: 2,
    # Occipital: Lateral Occipital sup/inf, Intracalcarine, Cuneal, Lingual, Occipital Fusiform, Supracalcarine, Occipital Pole
    21: 3, 22: 3, 23: 3, 31: 3, 35: 3, 39: 3, 46: 3, 47: 3,
    # Insular
    1: 4,
    # Limbic: Cingulate ant/post, Parahippocampal ant/post
    28: 5, 29: 5, 33: 5, 34: 5,
}

ORIGIN_RAS = (-72.0, -108.0, -52.0)
MAX_RAS = (72.0, 76.0, 84.0)
STEP_MM = 3.0


def _parcellate_hemisphere(mesh, prob_data, inv_affine):
    fc = mesh.triangles_center
    fn = mesh.face_normals
    lobe_prob = np.zeros((len(fc), len(LOBE_KEYS)), dtype=np.float32)

    for shift, weight in ((0.0, 1.0), (-1.5, 0.7), (-3.0, 0.4)):
        pts = fc + shift * fn
        ijk = np.rint(nib.affines.apply_affine(inv_affine, pts)).astype(int)
        in_b = np.all((ijk >= 0) & (ijk < prob_data.shape[:3]), axis=1)
        vi = ijk[in_b]
        raw = prob_data[vi[:, 0], vi[:, 1], vi[:, 2]]
        for ch, lb in HO_CHANNEL_TO_LOBE.items():
            lobe_prob[in_b, lb] += weight * raw[:, ch]

    labels = np.where(lobe_prob.max(axis=1) > 0, lobe_prob.argmax(axis=1), -1)
    adj = [[] for _ in range(len(fc))]
    for a, b in mesh.face_adjacency:
        adj[a].append(b)
        adj[b].append(a)

    # Fill unassigned medial-wall faces via multi-source BFS over cortical surface adjacency.
    q = deque(np.nonzero(labels >= 0)[0].tolist())
    while q:
        u = q.popleft()
        for v in adj[u]:
            if labels[v] == -1:
                labels[v] = labels[u]
                q.append(v)

    # Consolidate each lobe into a clean connected territory by absorbing stray islands.
    for _ in range(3):
        changed = False
        for lb in range(len(LOBE_KEYS)):
            idx = np.nonzero(labels == lb)[0]
            if not len(idx):
                continue
            in_lb = set(idx.tolist())
            visited = set()
            comps = []
            for start in idx:
                s = int(start)
                if s in visited:
                    continue
                comp = []
                dq = deque([s])
                visited.add(s)
                while dq:
                    u = dq.popleft()
                    comp.append(u)
                    for v in adj[u]:
                        if v in in_lb and v not in visited:
                            visited.add(v)
                            dq.append(v)
                comps.append(comp)
            comps.sort(key=len, reverse=True)
            for small in comps[1:]:
                small_set = set(small)
                counts = {}
                for u in small:
                    for v in adj[u]:
                        if v not in small_set:
                            counts[labels[v]] = counts.get(labels[v], 0) + 1
                if counts:
                    best_nb = max(counts, key=counts.get)
                    for u in small:
                        labels[u] = best_nb
                    changed = True
        if not changed:
            break

    # Remove isolated single-triangle boundary spikes.
    for _ in range(2):
        updated = labels.copy()
        for u in range(len(fc)):
            nbs = [labels[v] for v in adj[u]]
            if len(nbs) >= 2 and all(nb == nbs[0] for nb in nbs) and nbs[0] != labels[u]:
                updated[u] = nbs[0]
        labels = updated

    return fc, labels


def _encode_rle(flat_values: np.ndarray) -> str:
    parts = []
    cur = int(flat_values[0])
    cnt = 1
    for val in flat_values[1:]:
        v = int(val)
        if v == cur:
            cnt += 1
        else:
            parts.append(f"{cur}{np.base_repr(cnt, 36).lower()}")
            cur = v
            cnt = 1
    parts.append(f"{cur}{np.base_repr(cnt, 36).lower()}")
    return ",".join(parts)


def main():
    img = nib.as_closest_canonical(nib.load(HO_PROB))
    prob_data = np.asarray(img.dataobj)
    inv_affine = np.linalg.inv(img.affine)

    all_fc = []
    all_lbl = []
    for side in ("left", "right"):
        mesh = load_ras_meshes(ATLAS / f"cortex_{side}.glb")[f"{side.title()} pial cortex"]
        fc, labels = _parcellate_hemisphere(mesh, prob_data, inv_affine)
        all_fc.append(fc)
        all_lbl.append(labels)

    origin = np.asarray(ORIGIN_RAS, dtype=float)
    dims = np.ceil((np.asarray(MAX_RAS, dtype=float) - origin) / STEP_MM).astype(int) + 1
    gx = origin[0] + np.arange(dims[0]) * STEP_MM
    gy = origin[1] + np.arange(dims[1]) * STEP_MM
    gz = origin[2] + np.arange(dims[2]) * STEP_MM
    X, Y, Z = np.meshgrid(gx, gy, gz, indexing="ij")
    pts = np.column_stack([X.ravel(), Y.ravel(), Z.ravel()])

    tree = cKDTree(np.vstack(all_fc))
    _, nearest = tree.query(pts, workers=-1)
    grid = np.concatenate(all_lbl)[nearest].astype(np.uint8)
    rle = _encode_rle(grid)

    ts = f"""import type {{ RasPoint3D }} from '../types/neuro'

export const CORTEX_LOBE_KEYS = ['frontal', 'parietal', 'temporal', 'occipital', 'insular', 'limbic'] as const
export type CortexLobeKey = (typeof CORTEX_LOBE_KEYS)[number]

export const CORTEX_LOBE_GRID_SPEC = {{
  originRas: [{ORIGIN_RAS[0]}, {ORIGIN_RAS[1]}, {ORIGIN_RAS[2]}] as const,
  stepMm: {STEP_MM},
  dims: [{int(dims[0])}, {int(dims[1])}, {int(dims[2])}] as const,
}}

const LOBE_GRID_RLE =
  '{rle}'

let cachedGrid: Uint8Array | null = null

export function getCortexLobeGrid(): Uint8Array {{
  if (cachedGrid) return cachedGrid
  const [nx, ny, nz] = CORTEX_LOBE_GRID_SPEC.dims
  const out = new Uint8Array(nx * ny * nz)
  const tokens = LOBE_GRID_RLE.split(',')
  let offset = 0
  for (const token of tokens) {{
    const label = Number(token[0])
    const count = parseInt(token.slice(1), 36)
    out.fill(label, offset, offset + count)
    offset += count
  }}
  cachedGrid = out
  return out
}}

export function lookupCortexLobeIndex(ras: RasPoint3D): number {{
  const grid = getCortexLobeGrid()
  const [ox, oy, oz] = CORTEX_LOBE_GRID_SPEC.originRas
  const [nx, ny, nz] = CORTEX_LOBE_GRID_SPEC.dims
  const step = CORTEX_LOBE_GRID_SPEC.stepMm
  const ix = Math.max(0, Math.min(nx - 1, Math.round((ras[0] - ox) / step)))
  const iy = Math.max(0, Math.min(ny - 1, Math.round((ras[1] - oy) / step)))
  const iz = Math.max(0, Math.min(nz - 1, Math.round((ras[2] - oz) / step)))
  return grid[(ix * ny + iy) * nz + iz]
}}
"""
    OUT_TS.write_text(ts, encoding="utf-8")
    print(f"Wrote {OUT_TS} ({len(ts):,} bytes, {len(grid):,} voxels)")


if __name__ == "__main__":
    main()
