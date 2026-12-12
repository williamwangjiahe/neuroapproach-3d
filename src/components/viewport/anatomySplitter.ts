import * as THREE from 'three'
import { threeToRas } from '../../utils/coordinates'
import { applyOrganicSulcalShading } from './meshShading'

const CERVICAL_SPINE_PART_NAMES = [
  'C1 atlas',
  'C2 axis',
  'C2-C3 intervertebral disc',
  'C3 vertebra',
  'C3-C4 intervertebral disc',
  'C4 vertebra',
  'C4-C5 intervertebral disc',
] as const

const THALAMUS_REGION_NAMES = [
  'Pulvinar',
  'Dorsomedial and central thalamus',
  'Anterior thalamus',
] as const

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`
}

function readTriangleIndices(geo: THREE.BufferGeometry, vertCount: number): Uint32Array {
  const index = geo.getIndex()
  const triCount = index ? Math.floor(index.count / 3) : Math.floor(vertCount / 3)
  const out = new Uint32Array(triCount * 3)
  if (index) {
    for (let i = 0; i < out.length; i++) out[i] = index.getX(i)
  } else {
    for (let i = 0; i < out.length; i++) out[i] = i
  }
  return out
}

function buildSubmeshFromTriangles(
  source: THREE.Mesh,
  indices: Uint32Array,
  tris: readonly number[],
  name: string,
): THREE.Mesh {
  const geo = source.geometry
  const pos = geo.getAttribute('position')
  const normal = geo.getAttribute('normal')
  const color = geo.getAttribute('color')
  const remap = new Int32Array(pos.count).fill(-1)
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

  const subGeo = new THREE.BufferGeometry()
  subGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3))
  if (normArr) subGeo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3))
  if (colArr) subGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3))
  subGeo.setIndex(outIdx)

  const subMesh = new THREE.Mesh(subGeo, source.material)
  subMesh.name = name
  subMesh.matrix.copy(source.matrix)
  subMesh.matrix.decompose(subMesh.position, subMesh.quaternion, subMesh.scale)
  return subMesh
}

/**
 * Splits cervical_spine into its 7 anatomical connected components (C1 atlas through C4-C5 disc)
 * ordered superior-to-inferior by RAS Z centroid, independent of Meshopt triangle ordering.
 */
export function splitCervicalSpine(scene: THREE.Group): void {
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

  const indices = readTriangleIndices(geo, pos.count)
  const triCount = Math.floor(indices.length / 3)
  if (triCount === 0) return

  // Spatial welding key ensures vertices that share exact spatial coordinates merge even if unindexed.
  const vertRep = new Int32Array(pos.count)
  const spatialMap = new Map<string, number>()
  const vPos = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const key = `${Math.round(x * 2000)}:${Math.round(y * 2000)}:${Math.round(z * 2000)}`
    const existing = spatialMap.get(key)
    if (existing !== undefined) {
      vertRep[i] = existing
    } else {
      spatialMap.set(key, i)
      vertRep[i] = i
    }
  }

  const parent = new Int32Array(pos.count)
  for (let i = 0; i < parent.length; i++) parent[i] = vertRep[i]

  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]]
      x = parent[x]
    }
    return x
  }
  const unite = (a: number, b: number): void => {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent[rb] = ra
  }

  for (let t = 0; t < triCount; t++) {
    const i0 = indices[t * 3]
    const i1 = indices[t * 3 + 1]
    const i2 = indices[t * 3 + 2]
    unite(i0, i1)
    unite(i1, i2)
  }

  const compTris = new Map<number, number[]>()
  const compZSum = new Map<number, number>()
  for (let t = 0; t < triCount; t++) {
    const root = find(indices[t * 3])
    let list = compTris.get(root)
    if (!list) {
      list = []
      compTris.set(root, list)
      compZSum.set(root, 0)
    }
    list.push(t)
    const i0 = indices[t * 3]
    const i1 = indices[t * 3 + 1]
    const i2 = indices[t * 3 + 2]
    vPos.set(
      (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3,
      (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3,
      (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3,
    ).applyMatrix4(source.matrixWorld)
    const rasZ = threeToRas([vPos.x, vPos.y, vPos.z])[2]
    compZSum.set(root, compZSum.get(root)! + rasZ)
  }

  const components = [...compTris.entries()]
    .filter(([, tris]) => tris.length > 0)
    .map(([root, tris]) => ({
      tris,
      meanZ: compZSum.get(root)! / tris.length,
    }))
    .sort((a, b) => b.meanZ - a.meanZ)

  if (components.length !== CERVICAL_SPINE_PART_NAMES.length) return

  const parentObj = source.parent ?? scene
  parentObj.remove(source)
  for (let i = 0; i < components.length; i++) {
    parentObj.add(buildSubmeshFromTriangles(source, indices, components[i].tris, CERVICAL_SPINE_PART_NAMES[i]))
  }
  geo.dispose()
  scene.updateMatrixWorld(true)
}

/**
 * Separates the brainstem Medulla mesh at the foramen magnum plane (RAS Z = -70 mm)
 * into cranial Medulla and Upper cervical spinal cord.
 */
export function splitBrainstemMedulla(scene: THREE.Group, foramenMagnumZMm = -70): void {
  scene.updateMatrixWorld(true)
  let medullaMesh: THREE.Mesh | null = null
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    if (node.name === 'Medulla' || node.parent?.name === 'Medulla') {
      medullaMesh = node
    }
  })
  if (!medullaMesh) return

  const source: THREE.Mesh = medullaMesh
  const geo = source.geometry
  const pos = geo.getAttribute('position')
  if (!pos || pos.count === 0) return

  const indices = readTriangleIndices(geo, pos.count)
  const triCount = Math.floor(indices.length / 3)
  const medullaTris: number[] = []
  const cordTris: number[] = []
  const aVec = new THREE.Vector3()
  const bVec = new THREE.Vector3()
  const cVec = new THREE.Vector3()

  for (let t = 0; t < triCount; t++) {
    aVec.fromBufferAttribute(pos, indices[t * 3]).applyMatrix4(source.matrixWorld)
    bVec.fromBufferAttribute(pos, indices[t * 3 + 1]).applyMatrix4(source.matrixWorld)
    cVec.fromBufferAttribute(pos, indices[t * 3 + 2]).applyMatrix4(source.matrixWorld)
    const rasZ = threeToRas([
      (aVec.x + bVec.x + cVec.x) / 3,
      (aVec.y + bVec.y + cVec.y) / 3,
      (aVec.z + bVec.z + cVec.z) / 3,
    ])[2]
    if (rasZ >= foramenMagnumZMm) medullaTris.push(t)
    else cordTris.push(t)
  }

  if (medullaTris.length === 0 || cordTris.length === 0) return

  const parentObj = source.parent ?? scene
  parentObj.remove(source)
  parentObj.add(buildSubmeshFromTriangles(source, indices, medullaTris, 'Medulla'))
  parentObj.add(buildSubmeshFromTriangles(source, indices, cordTris, 'Upper cervical spinal cord'))
  geo.dispose()
  scene.updateMatrixWorld(true)
}

/**
 * Splits a unilateral thalamus mesh along its antero-posterior RAS Y extent into
 * Pulvinar (posterior 28%), Dorsomedial and central thalamus (middle 44%), and Anterior thalamus (anterior 28%).
 */
export function splitThalamusRegions(
  parentId: 'thalamus_left' | 'thalamus_right',
  scene: THREE.Group,
  defaultColor = '#C78A78',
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

  applyOrganicSulcalShading(geo, parentId, defaultColor)
  const indices = readTriangleIndices(geo, pos.count)
  const triCount = Math.floor(indices.length / 3)
  if (triCount === 0) return

  const aVec = new THREE.Vector3()
  const bVec = new THREE.Vector3()
  const cVec = new THREE.Vector3()
  const triY = new Float32Array(triCount)
  let minY = Infinity
  let maxY = -Infinity

  for (let t = 0; t < triCount; t++) {
    aVec.fromBufferAttribute(pos, indices[t * 3]).applyMatrix4(source.matrixWorld)
    bVec.fromBufferAttribute(pos, indices[t * 3 + 1]).applyMatrix4(source.matrixWorld)
    cVec.fromBufferAttribute(pos, indices[t * 3 + 2]).applyMatrix4(source.matrixWorld)
    const yRas = threeToRas([
      (aVec.x + bVec.x + cVec.x) / 3,
      (aVec.y + bVec.y + cVec.y) / 3,
      (aVec.z + bVec.z + cVec.z) / 3,
    ])[1]
    triY[t] = yRas
    if (yRas < minY) minY = yRas
    if (yRas > maxY) maxY = yRas
  }

  const spanY = Math.max(1e-4, maxY - minY)
  const labels = new Uint8Array(triCount)
  for (let t = 0; t < triCount; t++) {
    const ratio = (triY[t] - minY) / spanY
    labels[t] = ratio < 0.28 ? 0 : ratio < 0.72 ? 1 : 2
  }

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

  const buckets: number[][] = [[], [], []]
  for (let t = 0; t < triCount; t++) {
    buckets[smoothed[t]].push(t)
  }

  const parentObj = source.parent ?? scene
  parentObj.remove(source)
  for (let i = 0; i < THALAMUS_REGION_NAMES.length; i++) {
    if (buckets[i].length > 0) {
      parentObj.add(buildSubmeshFromTriangles(source, indices, buckets[i], THALAMUS_REGION_NAMES[i]))
    }
  }
  geo.dispose()
  scene.updateMatrixWorld(true)
}
