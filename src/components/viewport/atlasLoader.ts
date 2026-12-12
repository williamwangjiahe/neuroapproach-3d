import { useEffect, useSyncExternalStore } from 'react'
import * as THREE from 'three'
import type { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import manifest from '../../../public/assets/atlas/manifest.json'
import { subpartByRawNode, subpartsByParentId } from '../../data/neurovascularSubparts'
import type { RasPoint3D } from '../../types/neuro'
import { threeToRas } from '../../utils/coordinates'
import { splitBrainstemMedulla, splitCervicalSpine, splitThalamusRegions } from './anatomySplitter'
import { splitCortexIntoLobes } from './cortexLobeSplitter'

const tierOneIds = ['skin_head_neck', 'skull_vault', 'skull_base', 'cortex_right', 'cortex_left']
const priorityIds = [
  ...tierOneIds,
  // Dura, vessels, cranial nerves and glands.
  'dura_falx_tentorium', 'veins_dural_sinuses', 'arteries_willis_anterior', 'arteries_mca_right', 'arteries_mca_left',
  'arteries_posterior', 'veins_deep_galen', 'cn1_olfactory', 'cn2_optic', 'cn3_4_6_ocular', 'cn5_trigeminal', 'cn7_8_cpa', 'cn9_12_lower',
  'pituitary_sella', 'pineal',
  // Remaining anatomy, followed by any new entries in manifest order.
  'cerebellum', 'brainstem', 'ventricles', 'cervical_spine', 'basal_ganglia_right', 'basal_ganglia_left',
  'thalamus_right', 'thalamus_left', 'hippocampus_right', 'hippocampus_left', 'corpus_callosum',
]

export type SubpartBoundsRas = { centroidRas: RasPoint3D; radiusMm: number }

type AtlasEntry = Pick<(typeof manifest.structures)[number], 'id' | 'file'> &
  Partial<Pick<(typeof manifest.structures)[number], 'vertices' | 'faces' | 'centroidRas' | 'sha256'>>

export function atlasAssetUrl(entry: AtlasEntry, baseUrl = import.meta.env.BASE_URL): string {
  const query = entry.sha256
    ? `?v=${entry.sha256}`
    : entry.vertices !== undefined && entry.faces !== undefined
      ? `?v=${entry.vertices}-${entry.faces}-${(entry.centroidRas ?? []).map((value) => Math.round(value * 10)).join('_')}`
      : ''
  return `${baseUrl}assets/atlas/${entry.file}${query}`
}

export function orderAtlasEntries<T extends AtlasEntry>(entries: readonly T[]): T[] {
  const priority = new Map(priorityIds.map((id, index) => [id, index]))
  return [...entries].sort((a, b) => (priority.get(a.id) ?? priorityIds.length) - (priority.get(b.id) ?? priorityIds.length))
}

const orderedEntries = orderAtlasEntries(manifest.structures)
const concurrency = 4
const publishDelayMs = 120
const models = new Map<string, THREE.Group>()
const partBounds = new Map<string, SubpartBoundsRas>()
const failedIds = new Set<string>()
const listeners = new Set<() => void>()
const pending: AtlasEntry[] = []
let active = 0
let started = false
let tierOneReady = false
let publishTimer: ReturnType<typeof setTimeout> | undefined
let loader: Promise<GLTFLoader> | undefined

type AtlasLoadState = {
  models: ReadonlyMap<string, THREE.Group>
  partBounds: ReadonlyMap<string, SubpartBoundsRas>
  loaded: number
  total: number
  failed: number
  retryFailed: () => void
}

const initialSnapshot: AtlasLoadState = {
  models: new Map(), partBounds: new Map(), loaded: 0, total: orderedEntries.length, failed: 0, retryFailed,
}
let snapshot = initialSnapshot

function resolveSubpartName(
  parentId: string,
  mesh: THREE.Mesh,
  parser?: GLTF['parser'],
): string | undefined {
  let current: THREE.Object3D | null = mesh
  let fallbackName: string | undefined
  while (current) {
    const assoc = parser?.associations?.get(current) as { nodes?: number } | undefined
    const nodes = (parser?.json as { nodes?: Array<{ name?: string }> } | undefined)?.nodes
    const rawName = assoc?.nodes !== undefined ? nodes?.[assoc.nodes]?.name : undefined
    if (rawName) {
      if (subpartByRawNode(parentId, rawName)) return rawName
      fallbackName ??= rawName
    }
    if (current.name && subpartByRawNode(parentId, current.name)) return current.name
    current = current.parent
  }
  return fallbackName ?? (mesh.name || undefined)
}

function indexNeurovascularSubparts(parentId: string, scene: THREE.Group, parser?: GLTF['parser']) {
  if (!subpartsByParentId.has(parentId)) return
  scene.updateMatrixWorld(true)
  const vertex = new THREE.Vector3()
  const extents = new Map<string, { min: [number, number, number]; max: [number, number, number] }>()

  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    const rawNodeName = resolveSubpartName(parentId, node, parser)
    const meta = rawNodeName ? subpartByRawNode(parentId, rawNodeName) : undefined
    node.userData.rawNodeName = rawNodeName
    node.userData.partId = meta?.partId
    if (!meta) return

    const position = node.geometry.getAttribute('position')
    if (!position) return
    let box = extents.get(meta.partId)
    if (!box) {
      box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
      extents.set(meta.partId, box)
    }
    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld)
      const [rx, ry, rz] = threeToRas([vertex.x, vertex.y, vertex.z])
      if (rx < box.min[0]) box.min[0] = rx
      if (ry < box.min[1]) box.min[1] = ry
      if (rz < box.min[2]) box.min[2] = rz
      if (rx > box.max[0]) box.max[0] = rx
      if (ry > box.max[1]) box.max[1] = ry
      if (rz > box.max[2]) box.max[2] = rz
    }
  })

  for (const [partId, { min, max }] of extents) {
    if (!min.every(Number.isFinite) || !max.every(Number.isFinite)) continue
    partBounds.set(partId, {
      centroidRas: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
      radiusMm: Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2,
    })
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function publish() {
  clearTimeout(publishTimer)
  publishTimer = undefined
  const changed = models.size !== snapshot.loaded
  snapshot = {
    ...snapshot,
    models: changed ? new Map(models) : snapshot.models,
    partBounds: changed ? new Map(partBounds) : snapshot.partBounds,
    loaded: models.size,
    failed: failedIds.size,
  }
  listeners.forEach((listener) => listener())
}

async function createLoader() {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ])
  await MeshoptDecoder.ready
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
}

async function loadEntry(entry: AtlasEntry) {
  const { id } = entry
  try {
    const gltfLoader = await (loader ??= createLoader())
    const gltf = await gltfLoader.loadAsync(atlasAssetUrl(entry))
    if (id === 'cortex_left' || id === 'cortex_right') {
      splitCortexIntoLobes(id, gltf.scene)
    } else if (id === 'cervical_spine') {
      splitCervicalSpine(gltf.scene)
    } else if (id === 'brainstem') {
      splitBrainstemMedulla(gltf.scene)
    } else if (id === 'thalamus_left' || id === 'thalamus_right') {
      splitThalamusRegions(id, gltf.scene)
    }
    indexNeurovascularSubparts(id, gltf.scene, gltf.parser)
    models.set(id, gltf.scene)
  } catch {
    failedIds.add(id)
  }
  active--
  if (failedIds.has(id)) publish()
  else {
    const completedTierOne = !tierOneReady && tierOneIds.every((tierOneId) => models.has(tierOneId))
    if (completedTierOne) tierOneReady = true
    if (models.size === 1 || completedTierOne || models.size === orderedEntries.length) publish()
    else publishTimer ??= setTimeout(publish, publishDelayMs)
  }
  drainQueue()
}

function drainQueue() {
  while (active < concurrency) {
    const next = pending.shift()
    if (!next) break
    active++
    void loadEntry(next)
  }
}

function retryFailed() {
  if (!failedIds.size) return
  pending.unshift(...orderedEntries.filter(({ id }) => failedIds.has(id)))
  failedIds.clear()
  loader = undefined
  publish()
  drainQueue()
}

export function startAtlasPreload() {
  if (started) return
  started = true
  pending.push(...orderedEntries)
  drainQueue()
}

export function useAtlasLoadState(enabled = true) {
  useEffect(() => {
    if (enabled) startAtlasPreload()
  }, [enabled])

  return useSyncExternalStore(subscribe, getSnapshot, getInitialSnapshot)
}

function getSnapshot() { return snapshot }
function getInitialSnapshot() { return initialSnapshot }
