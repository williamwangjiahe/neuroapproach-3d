// @vitest-environment node
import * as THREE from 'three'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { MultiSelectSpatialOverlay } from '../components/viewport/MultiSelectSpatialOverlay'
import { selectionTargetKey } from '../store/useAppStore'
import {
  CameraDepthBridge,
  computeCameraDepthDeltaMm,
  computeRelativeSpatialDelta,
  resolveSelectionTargetRas,
  resolveSelectionTargetRasStrict,
} from '../utils/spatialRelation'
import type { RasPoint3D, SelectionTarget } from '../types/neuro'

const overlayHooks = vi.hoisted(() => ({ useFrame: vi.fn(), useAppStore: vi.fn(), useAtlasLoadState: vi.fn() }))
vi.mock('@react-three/fiber', () => ({ useFrame: overlayHooks.useFrame }))
vi.mock('@react-three/drei', () => ({ Line: () => null }))
vi.mock('../components/viewport/ViewportLabels', () => ({ ProjectedLabel: () => null }))
vi.mock('../components/viewport/atlasLoader', () => ({ useAtlasLoadState: overlayHooks.useAtlasLoadState }))
vi.mock('../store/useAppStore', async (importOriginal) => ({
  ...await importOriginal<typeof import('../store/useAppStore')>(),
  useAppStore: overlayHooks.useAppStore,
}))

describe('spatialRelation', () => {
  it('computes anatomical axis labels using lateral/medial for same hemisphere and right/left across midline', () => {
    const sameSide = computeRelativeSpatialDelta([14, 2, -16], [24, 6, -8])
    expect(sameSide.distanceMm).toBeCloseTo(Math.hypot(10, 4, 8), 4)
    expect(sameSide.axes.map((a) => `${a.directionLabel}:${a.deltaMm}`)).toEqual([
      '偏外:10',
      '偏上:8',
      '偏前:4',
    ])
    expect(sameSide.summaryText).toBe('偏外 10.0 · 偏上 8.0 mm')

    const medial = computeRelativeSpatialDelta([24, 6, -8], [14, -4, -18])
    expect(medial.axes.map((a) => a.directionLabel)).toEqual(['偏下', '偏后', '偏内'])

    const acrossMidline = computeRelativeSpatialDelta([-12, 0, 0], [8, 0, 0])
    expect(acrossMidline.axes[0].directionLabel).toBe('偏右')

    const coincident = computeRelativeSpatialDelta([10, 20, -30], [10.2, 20.1, -30.2])
    expect(coincident.axes).toHaveLength(0)
    expect(coincident.summaryText).toBe('基本重合')
  })

  it('computes signed camera depth delta in millimeters along active sightline', () => {
    const camPos = new THREE.Vector3(0, 0, 4)
    const camForward = new THREE.Vector3(0, 0, -1)
    const refWorld = new THREE.Vector3(0, 0, 0)
    const nearerTarget = new THREE.Vector3(0, 0, 0.12)
    const fartherTarget = new THREE.Vector3(0, 0, -0.15)
    const coplanarTarget = new THREE.Vector3(0.5, 0.2, 0.002)

    const nearer = computeCameraDepthDeltaMm(refWorld, nearerTarget, camPos, camForward)
    expect(nearer.relation).toBe('nearer')
    expect(nearer.label).toBe('更近镜头 12.0 mm')

    const farther = computeCameraDepthDeltaMm(refWorld, fartherTarget, camPos, camForward)
    expect(farther.relation).toBe('farther')
    expect(farther.label).toBe('更远镜头 15.0 mm')

    const coplanar = computeCameraDepthDeltaMm(refWorld, coplanarTarget, camPos, camForward)
    expect(coplanar.relation).toBe('coplanar')
    expect(coplanar.label).toBe('同景深')
  })

  it('resolves subpart centroids with catalog fallback and dedupes CameraDepthBridge notifications', () => {
    const bounds = new Map([
      ['cn2_optic::left-cn-ii-optic-nerve', { centroidRas: [-12, 18, -14] as [number, number, number], radiusMm: 12 }],
    ])
    expect(resolveSelectionTargetRas({ kind: 'part', structureId: 'cn2_optic', partId: 'cn2_optic::left-cn-ii-optic-nerve' }, bounds))
      .toEqual([-12, 18, -14])
    expect(resolveSelectionTargetRas({ kind: 'structure', structureId: 'brainstem' }, bounds))
      .toBeTruthy()

    const bridge = new CameraDepthBridge()
    let calls = 0
    const unsub = bridge.subscribe(() => { calls++ })
    bridge.update('a::b', { deltaMm: -5.2, relation: 'nearer', label: '更近镜头 5.2 mm' })
    bridge.update('a::b', { deltaMm: -5.24, relation: 'nearer', label: '更近镜头 5.2 mm' })
    expect(calls).toBe(1)
    bridge.prune(new Set())
    expect(calls).toBe(2)
    unsub()
  })

  it('marks unloaded subpart centroids pending until real bounds arrive', () => {
    const target: SelectionTarget = { kind: 'part', structureId: 'cn2_optic', partId: 'cn2_optic::left-cn-ii-optic-nerve' }
    const bounds = new Map<string, { centroidRas: RasPoint3D }>()
    expect(resolveSelectionTargetRas(target, bounds)).toBeTruthy()
    expect(resolveSelectionTargetRasStrict(target, bounds)).toEqual({ ras: null, isPending: true })
    bounds.set(target.partId, { centroidRas: [-12, 18, -14] })
    expect(resolveSelectionTargetRasStrict(target, bounds)).toEqual({ ras: [-12, 18, -14], isPending: false })

    const structure: SelectionTarget = { kind: 'structure', structureId: 'brainstem' }
    expect(resolveSelectionTargetRasStrict(structure, bounds)).toEqual({
      ras: resolveSelectionTargetRas(structure, bounds), isPending: false,
    })
  })

  it('updates camera depth beyond five comparisons and skips pending subparts', () => {
    const targets = Array.from({ length: 8 }, (_, i) => ({
      kind: 'part', structureId: 'cn2_optic', partId: `part-${i}`,
    } as const))
    const bounds = new Map<string, { centroidRas: RasPoint3D }>(targets.slice(0, 7).map((target, i) => [
      target.partId, { centroidRas: [0, i * 2, 0] },
    ]))
    const state = { multiSelectedTargets: targets, showMultiSelectRulers: false }
    overlayHooks.useAppStore.mockImplementation((select: (appState: typeof state) => unknown) => select(state))
    overlayHooks.useAtlasLoadState.mockReturnValue({ partBounds: bounds })
    const bridge = new CameraDepthBridge()
    renderToStaticMarkup(createElement(MultiSelectSpatialOverlay, { cameraDepthBridge: bridge, specimenGroupRef: { current: null } }))
    const camera = new THREE.PerspectiveCamera()
    camera.position.z = 4
    const frame = overlayHooks.useFrame.mock.calls.at(-1)![0]
    frame({ camera })

    const key = (i: number) => `${selectionTargetKey(targets[0])}::${selectionTargetKey(targets[i])}`
    expect(bridge.get(key(6))).toEqual({ deltaMm: -12, relation: 'nearer', label: '更近镜头 12.0 mm' })
    expect(bridge.get(key(7))).toBeUndefined()
  })
})
