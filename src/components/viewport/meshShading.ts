import * as THREE from 'three'

const shadedGeometries = new WeakSet<THREE.BufferGeometry>()
const organicStructures = new Set([
  'cortex_left',
  'cortex_right',
  'cerebellum',
  'brainstem',
  'hippocampus_left',
  'hippocampus_right',
])

/**
 * Computes deterministic Laplacian-curvature sulcal ambient occlusion in vertex colors
 * so cortical sulci, cerebellar folia, and brainstem grooves show anatomical depth
 * without mutating any source .glb files.
 */
export function applyOrganicSulcalShading(
  geometry: THREE.BufferGeometry,
  structureId: string,
  baseHex: string,
): boolean {
  if (!organicStructures.has(structureId)) return false
  if (geometry.hasAttribute('color')) return true
  if (shadedGeometries.has(geometry)) return geometry.hasAttribute('color')

  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  if (!position || !normal || position.count === 0) return false

  const count = position.count
  const avgX = new Float32Array(count)
  const avgY = new Float32Array(count)
  const avgZ = new Float32Array(count)
  const deg = new Uint16Array(count)

  const addEdge = (a: number, b: number) => {
    avgX[a] += position.getX(b)
    avgY[a] += position.getY(b)
    avgZ[a] += position.getZ(b)
    deg[a] += 1
  }

  const index = geometry.getIndex()
  if (index) {
    const arr = index.array
    for (let i = 0; i + 2 < arr.length; i += 3) {
      const a = arr[i]
      const b = arr[i + 1]
      const c = arr[i + 2]
      addEdge(a, b); addEdge(a, c)
      addEdge(b, a); addEdge(b, c)
      addEdge(c, a); addEdge(c, b)
    }
  } else {
    for (let i = 0; i + 2 < count; i += 3) {
      const a = i
      const b = i + 1
      const c = i + 2
      addEdge(a, b); addEdge(a, c)
      addEdge(b, a); addEdge(b, c)
      addEdge(c, a); addEdge(c, b)
    }
  }

  const colors = new Float32Array(count * 3)
  const base = new THREE.Color(baseHex)
  const sulcusTint = new THREE.Color('#6F3430')
  const crownTint = base.clone().lerp(new THREE.Color('#FFF2E6'), 0.16)
  const working = new THREE.Color()

  const isCortex = structureId === 'cortex_left' || structureId === 'cortex_right'
  const curvatureScale = isCortex ? 3.2 : 2.2

  for (let i = 0; i < count; i++) {
    let signedOffset = 0
    if (deg[i] > 0) {
      const lx = position.getX(i) - avgX[i] / deg[i]
      const ly = position.getY(i) - avgY[i] / deg[i]
      const lz = position.getZ(i) - avgZ[i] / deg[i]
      signedOffset = lx * normal.getX(i) + ly * normal.getY(i) + lz * normal.getZ(i)
    }
    // Positive = gyral crown, Negative = sulcal depth/fissure
    const t = Math.tanh(signedOffset * curvatureScale)
    if (t < 0) {
      const sulcalDepth = Math.min(1, -t)
      working.copy(base).lerp(sulcusTint, sulcalDepth * (isCortex ? 0.56 : 0.42))
    } else {
      working.copy(base).lerp(crownTint, t * 0.5)
    }
    colors[i * 3] = working.r
    colors[i * 3 + 1] = working.g
    colors[i * 3 + 2] = working.b
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  shadedGeometries.add(geometry)
  return true
}
