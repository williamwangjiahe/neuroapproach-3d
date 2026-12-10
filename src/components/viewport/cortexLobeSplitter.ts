import * as THREE from 'three'
import { lookupCortexLobeIndex } from '../../data/cortexLobeGrid'
import { threeToRas } from '../../utils/coordinates'
import { applyOrganicSulcalShading } from './meshShading'

const LOBE_RAW_SUFFIXES = [
  'Frontal lobe',
  'Parietal lobe',
  'Temporal lobe',
  'Occipital lobe',
  'Insular lobe',
  'Limbic lobe',
] as const

const LOBE_COUNT = LOBE_RAW_SUFFIXES.length

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`
}

/**
 * Splits a monolithic left/right cortical hemisphere mesh into 6 anatomical lobes
 * (Frontal, Parietal, Temporal, Occipital, Insular, Limbic) in MNI152 RAS+ space.
 * Sulcal curvature shading is baked first on the intact closed mesh so boundaries stay seamless.
 */
export function splitCortexIntoLobes(
  parentId: 'cortex_left' | 'cortex_right',
  scene: THREE.Group,
  defaultColor = '#D9B3A6',
): void {
  const sourceMeshes: THREE.Mesh[] = []
  scene.updateMatrixWorld(true)
  scene.traverse((node) => {
    if (node instanceof THREE.Mesh) sourceMeshes.push(node)
  })
  if (sourceMeshes.length !== 1) return

  const source = sourceMeshes[0]
  const geo = source.geometry
  const pos = geo.getAttribute('position')
  if (!pos || pos.count === 0) return

  // Compute sulcal shading once on the closed intact hemisphere before partitioning triangles.
  applyOrganicSulcalShading(geo, parentId, defaultColor)
  const normal = geo.getAttribute('normal')
  const color = geo.getAttribute('color')
  const index = geo.getIndex()
  const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3)
  if (triCount === 0) return

  const indices = new Uint32Array(triCount * 3)
  if (index) {
    for (let i = 0; i < triCount * 3; i++) indices[i] = index.getX(i)
  } else {
    for (let i = 0; i < triCount * 3; i++) indices[i] = i
  }

  const labels = new Uint8Array(triCount)
  const aVec = new THREE.Vector3()
  const bVec = new THREE.Vector3()
  const cVec = new THREE.Vector3()

  for (let t = 0; t < triCount; t++) {
    const i0 = indices[t * 3]
    const i1 = indices[t * 3 + 1]
    const i2 = indices[t * 3 + 2]
    aVec.fromBufferAttribute(pos, i0).applyMatrix4(source.matrixWorld)
    bVec.fromBufferAttribute(pos, i1).applyMatrix4(source.matrixWorld)
    cVec.fromBufferAttribute(pos, i2).applyMatrix4(source.matrixWorld)
    const cx = (aVec.x + bVec.x + cVec.x) / 3
    const cy = (aVec.y + bVec.y + cVec.y) / 3
    const cz = (aVec.z + bVec.z + cVec.z) / 3
    labels[t] = lookupCortexLobeIndex(threeToRas([cx, cy, cz]))
  }

  // One fast edge-neighbor smoothing pass removes single-triangle boundary speckles.
  const edgeToTris = new Map<string, number[]>()
  for (let t = 0; t < triCount; t++) {
    const i0 = indices[t * 3]
    const i1 = indices[t * 3 + 1]
    const i2 = indices[t * 3 + 2]
    for (const key of [edgeKey(i0, i1), edgeKey(i1, i2), edgeKey(i2, i0)]) {
      let list = edgeToTris.get(key)
      if (!list) {
        list = []
        edgeToTris.set(key, list)
      }
      list.push(t)
    }
  }
  const smoothed = new Uint8Array(labels)
  const nbLabels: number[] = []
  for (let t = 0; t < triCount; t++) {
    nbLabels.length = 0
    const i0 = indices[t * 3]
    const i1 = indices[t * 3 + 1]
    const i2 = indices[t * 3 + 2]
    for (const key of [edgeKey(i0, i1), edgeKey(i1, i2), edgeKey(i2, i0)]) {
      const list = edgeToTris.get(key)
      if (!list) continue
      for (const other of list) {
        if (other !== t) nbLabels.push(labels[other])
      }
    }
    if (nbLabels.length === 3 && nbLabels[0] === nbLabels[1] && nbLabels[1] === nbLabels[2] && nbLabels[0] !== labels[t]) {
      smoothed[t] = nbLabels[0]
    }
  }

  const buckets: number[][] = Array.from({ length: LOBE_COUNT }, () => [])
  for (let t = 0; t < triCount; t++) {
    buckets[smoothed[t]].push(t)
  }

  const sidePrefix = parentId === 'cortex_left' ? 'Left' : 'Right'
  const parentObj = source.parent ?? scene
  const sourceMatrix = source.matrix.clone()
  parentObj.remove(source)
  geo.dispose()

  const remap = new Int32Array(pos.count)
  for (let lobeIdx = 0; lobeIdx < LOBE_COUNT; lobeIdx++) {
    const tris = buckets[lobeIdx]
    if (tris.length === 0) continue

    remap.fill(-1)
    const outVerts: number[] = []
    const outIdx: number[] = []

    for (const t of tris) {
      for (let k = 0; k < 3; k++) {
        const oldVid = indices[t * 3 + k]
        let newVid = remap[oldVid]
        if (newVid === -1) {
          newVid = outVerts.length
          remap[oldVid] = newVid
          outVerts.push(oldVid)
        }
        outIdx.push(newVid)
      }
    }

    const vCount = outVerts.length
    const posArr = new Float32Array(vCount * 3)
    const normArr = normal ? new Float32Array(vCount * 3) : null
    const colArr = color ? new Float32Array(vCount * 3) : null

    for (let i = 0; i < vCount; i++) {
      const oldVid = outVerts[i]
      posArr[i * 3] = pos.getX(oldVid)
      posArr[i * 3 + 1] = pos.getY(oldVid)
      posArr[i * 3 + 2] = pos.getZ(oldVid)
      if (normArr && normal) {
        normArr[i * 3] = normal.getX(oldVid)
        normArr[i * 3 + 1] = normal.getY(oldVid)
        normArr[i * 3 + 2] = normal.getZ(oldVid)
      }
      if (colArr && color) {
        colArr[i * 3] = color.getX(oldVid)
        colArr[i * 3 + 1] = color.getY(oldVid)
        colArr[i * 3 + 2] = color.getZ(oldVid)
      }
    }

    const lobeGeo = new THREE.BufferGeometry()
    lobeGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3))
    if (normArr) lobeGeo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3))
    if (colArr) lobeGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3))
    lobeGeo.setIndex(outIdx)

    const rawNodeName = `${sidePrefix} ${LOBE_RAW_SUFFIXES[lobeIdx]}`
    const lobeMesh = new THREE.Mesh(lobeGeo, source.material)
    lobeMesh.name = rawNodeName
    lobeMesh.matrix.copy(sourceMatrix)
    lobeMesh.matrix.decompose(lobeMesh.position, lobeMesh.quaternion, lobeMesh.scale)
    parentObj.add(lobeMesh)
  }
  scene.updateMatrixWorld(true)
}
