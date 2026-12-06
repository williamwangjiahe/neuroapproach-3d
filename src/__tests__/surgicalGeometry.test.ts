// @vitest-environment node
import { Vector3 } from 'three'
import { expect, it } from 'vitest'
import { SURGICAL_APPROACHES } from '../data/approaches'
import { getReachRegionMatrix, getSurgicalGeometry, world } from '../components/viewport/surgicalGeometry'
import { evaluateApproachCoverage } from '../engine/reachEvaluator'
import type { ReachRegionPrimitive } from '../types/neuro'
import { threeToRas } from '../utils/coordinates'

it('uses and reflects both Kempe limbs with a fallback to the default or legacy incision', () => {
  const approach = SURGICAL_APPROACHES.find(({ id }) => id === 'trauma-hemispheric-flap')!
  const kempe = approach.incisionVariants.find(({ id }) => id === 'trauma-kempe')!
  const right = getSurgicalGeometry(approach, false, kempe.id)
  const left = getSurgicalGeometry(approach, true, kempe.id)
  expect(right.incision).toEqual(kempe.pointsRas.map(world))
  expect(right.secondaryIncision).toEqual(kempe.secondaryPointsRas!.map(world))
  expect(left.incision).toEqual(right.incision.map((point) => point.clone().setX(-point.x)))
  expect(left.secondaryIncision).toEqual(right.secondaryIncision.map((point) => point.clone().setX(-point.x)))
  const fallback = getSurgicalGeometry(approach, false, 'unknown')
  expect(fallback.incision).toEqual(approach.incision.pointsRas.map(world))
  expect(fallback.secondaryIncision).toEqual([])
  expect(getSurgicalGeometry({ ...approach, incisionVariants: [] }, false)).toEqual(fallback)
})

it('renders a reflected, rotated ellipsoid in the same coordinates used to evaluate coverage', () => {
  const coreRegion: ReachRegionPrimitive = {
    centerRas: [10, 20, 30], radiiRasMm: [11, 3, 5], rotationDeg: [18, 37, -29],
  }
  const approach = SURGICAL_APPROACHES[0]
  const route = { ...approach, reachEnvelope: { ...approach.reachEnvelope, coreRegions: [coreRegion], extendedRegions: [] } }
  const matrix = getReachRegionMatrix(coreRegion, false)
  const mirror = getReachRegionMatrix(coreRegion, true)
  expect(new Vector3().applyMatrix4(mirror)).toEqual(world([-10, 20, 30]))

  for (const axis of [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]) {
    const right = axis.clone().applyMatrix4(matrix)
    expect(axis.clone().applyMatrix4(mirror)).toEqual(right.setX(-right.x))
    for (const [scale, status] of [[0.99, 'full'], [1.01, 'uncovered']] as const) {
      const point = axis.clone().multiplyScalar(scale).applyMatrix4(mirror)
      const coverage = evaluateApproachCoverage(route, { centerRas: threeToRas(point.toArray()), radiusMm: 0 }, true)
      expect(coverage.status).toBe(status)
    }
  }
})

it('uses the selected variant flap and burr holes for the reflected geometry and the cutaway', () => {
  const approach = SURGICAL_APPROACHES.find(({ id }) => id === 'pterional')!
  const mini = approach.incisionVariants.find(({ id }) => id === 'pterional-mini')!
  const override = mini.craniotomyOverride!
  const standard = getSurgicalGeometry(approach, false)
  const selected = getSurgicalGeometry(approach, false, mini.id)
  const reflected = getSurgicalGeometry(approach, true, mini.id)
  expect(selected.flap).toEqual(override.boneFlapRas.map(world))
  expect(selected.burrHoles).toEqual(override.burrHolesRas.map(world))
  expect(selected.flap).not.toEqual(standard.flap)
  expect(selected.burrHoles).not.toEqual(standard.burrHoles)
  expect(selected.opening?.vertices).toHaveLength(override.boneFlapRas.length)
  expect(selected.opening).not.toEqual(standard.opening)
  expect(reflected.flap).toEqual(selected.flap.map((point) => point.clone().setX(-point.x)))
  expect(reflected.burrHoles).toEqual(selected.burrHoles.map((point) => point.clone().setX(-point.x)))
  expect(selected.drillingZone).toEqual(override.boneDrillingRas!.map(world))
  expect(selected.drillingLabel).toEqual(override.boneDrillingLabel)
  expect(selected.drillingZone).not.toEqual(standard.drillingZone)
  expect(reflected.drillingZone).toEqual(selected.drillingZone.map((point) => point.clone().setX(-point.x)))
  const rightDrill = selected.drillingOpening!
  const leftDrill = reflected.drillingOpening!
  expect(rightDrill.vertices).toHaveLength(selected.drillingZone.length)
  expect(leftDrill.origin.x).toBeCloseTo(-rightDrill.origin.x)
  expect(leftDrill.origin.y).toBeCloseTo(rightDrill.origin.y)
  expect(leftDrill.origin.z).toBeCloseTo(rightDrill.origin.z)
  expect(leftDrill.normal.dot(rightDrill.normal.clone().setX(-rightDrill.normal.x))).toBeCloseTo(1)
  leftDrill.vertices.forEach(({ x, y }, index) => {
    expect(x).toBeCloseTo(rightDrill.vertices[index].x)
    expect(y).toBeCloseTo(-rightDrill.vertices[index].y)
  })
})

it('leaves drilling overlays absent for approaches without drilling data', () => {
  const approach = SURGICAL_APPROACHES.find(({ id }) => id === 'endoscopic-endonasal')!
  expect(getSurgicalGeometry(approach, false)).toMatchObject({
    drillingZone: [], drillingLabel: null, drillingOpening: null,
  })
})

it.each([
  ['subfrontal-unilateral', 'subfrontal'],
  ['retrosigmoid-linear', 'retrosigmoid'],
  ['retrosigmoid-c', 'retrosigmoid'],
  ['retrosigmoid-lazy-s', 'retrosigmoid'],
])('builds a reflected drilling overlay and cutaway for %s', (variantId, approachId) => {
  const approach = SURGICAL_APPROACHES.find(({ id }) => id === approachId)!
  const variant = approach.incisionVariants.find(({ id }) => id === variantId)!
  const craniotomy = variant.craniotomyOverride ?? approach.craniotomy
  const right = getSurgicalGeometry(approach, false, variantId)
  const left = getSurgicalGeometry(approach, true, variantId)

  expect(right.drillingZone).toEqual(craniotomy.boneDrillingRas!.map(world))
  expect(right.drillingLabel).toEqual(craniotomy.boneDrillingLabel)
  expect(left.drillingZone).toEqual(right.drillingZone.map((point) => point.clone().setX(-point.x)))
  expect(right.drillingOpening?.vertices).toHaveLength(right.drillingZone.length)
  expect(left.drillingOpening?.vertices).toHaveLength(left.drillingZone.length)
})
