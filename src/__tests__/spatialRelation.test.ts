// @vitest-environment node
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import {
  CameraDepthBridge,
  computeCameraDepthDeltaMm,
  computeRelativeSpatialDelta,
  resolveSelectionTargetRas,
} from '../utils/spatialRelation'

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
})
