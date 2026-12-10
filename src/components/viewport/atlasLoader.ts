import { useEffect, useSyncExternalStore } from 'react'
import type { Group } from 'three'
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import manifest from '../../../public/assets/atlas/manifest.json'

const tierOneIds = ['skin_head_neck', 'skull_vault', 'skull_base', 'cortex_right', 'cortex_left']
const priorityIds = [
  ...tierOneIds,
  // Dura, vessels, cranial nerves and glands.
  'dura_falx_tentorium', 'veins_dural_sinuses', 'arteries_willis_anterior', 'arteries_mca_right', 'arteries_mca_left',
  'arteries_posterior', 'veins_deep_galen', 'cn2_optic', 'cn3_4_6_ocular', 'cn5_trigeminal', 'cn7_8_cpa', 'cn9_12_lower',
  'pituitary_sella', 'pineal',
  // Remaining anatomy, followed by any new entries in manifest order.
  'cerebellum', 'brainstem', 'ventricles', 'cervical_spine', 'basal_ganglia_right', 'basal_ganglia_left',
  'thalamus_right', 'thalamus_left', 'hippocampus_right', 'hippocampus_left', 'corpus_callosum',
]

type AtlasEntry = Pick<(typeof manifest.structures)[number], 'id' | 'file'> &
  Partial<Pick<(typeof manifest.structures)[number], 'vertices' | 'faces' | 'centroidRas'>>

export function atlasAssetUrl(entry: AtlasEntry, baseUrl = import.meta.env.BASE_URL): string {
  const query = entry.vertices !== undefined && entry.faces !== undefined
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
const models = new Map<string, Group>()
const failedIds = new Set<string>()
const listeners = new Set<() => void>()
const pending: AtlasEntry[] = []
let active = 0
let started = false
let tierOneReady = false
let publishTimer: ReturnType<typeof setTimeout> | undefined
let loader: Promise<GLTFLoader> | undefined

type AtlasLoadState = {
  models: ReadonlyMap<string, Group>
  loaded: number
  total: number
  failed: number
  retryFailed: () => void
}

const initialSnapshot: AtlasLoadState = { models: new Map(), loaded: 0, total: orderedEntries.length, failed: 0, retryFailed }
let snapshot = initialSnapshot

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function publish() {
  clearTimeout(publishTimer)
  publishTimer = undefined
  snapshot = { ...snapshot, models: models.size === snapshot.loaded ? snapshot.models : new Map(models), loaded: models.size, failed: failedIds.size }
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
    const { scene } = await gltfLoader.loadAsync(atlasAssetUrl(entry))
    models.set(id, scene)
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
