// @vitest-environment node
import { CatmullRomCurve3, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { SURGICAL_APPROACHES } from '../data/approaches'
import { getActiveEntryRas, getCorridorLengthMm, getCorridorWaypointsRas, getReachRegionMatrix, getSurgicalGeometry, sampleCorridorPath, world } from '../components/viewport/surgicalGeometry'
import { evaluateApproachCoverage } from '../engine/reachEvaluator'
import type { RasPoint3D, ReachRegionPrimitive } from '../types/neuro'
import { distanceRasMm, threeToRas } from '../utils/coordinates'

it('uses and reflects the extended hemispheric geometry and falls back to the standard incision', () => {
  const approach = SURGICAL_APPROACHES.find(({ id }) => id === 'trauma-hemispheric-flap')!
  const extended = approach.incisionVariants.find(({ id }) => id === 'trauma-extended-rqm')!
  const override = extended.craniotomyOverride!
  const right = getSurgicalGeometry(approach, false, extended.id)
  const left = getSurgicalGeometry(approach, true, extended.id)
  const reflect = (points: Vector3[]) => points.map((point) => point.clone().setX(-point.x))

  expect(right.incision).toEqual(extended.pointsRas.map(world))
  expect(right.flap).toEqual(override.boneFlapRas.map(world))
  expect(right.burrHoles).toEqual(override.burrHolesRas.map(world))
  expect(right.drillingZone).toEqual(override.boneDrillingRas!.map(world))
  expect(right.drillingLabel).toEqual(override.boneDrillingLabel)
  const leftGeo = extended.leftSideGeometry!
  expect(leftGeo).toBeDefined()
  expect(left.incision).toEqual(leftGeo.pointsRas.map(world))
  expect(left.flap).toEqual(leftGeo.boneFlapRas.map(world))
  expect(left.burrHoles).toEqual(leftGeo.burrHolesRas.map(world))
  expect(left.drillingZone).toEqual(leftGeo.boneDrillingRas!.map(world))

  const secondaryPointsRas = [[29, 12, 70], [9, 12, 88]] satisfies RasPoint3D[]
  const fixture = { ...approach, incisionVariants: [{ ...extended, secondaryPointsRas }] }
  const secondary = getSurgicalGeometry(fixture, false, extended.id).secondaryIncision
  expect(secondary).toEqual(secondaryPointsRas.map(world))
  expect(getSurgicalGeometry(fixture, true, extended.id).secondaryIncision).toEqual(reflect(secondary))

  const fallback = getSurgicalGeometry(approach, false, 'unknown')
  expect(fallback.incision).toEqual(approach.incision.pointsRas.map(world))
  expect(fallback.flap).toEqual(approach.craniotomy.boneFlapRas.map(world))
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

it('derives active entry from override flap centroid and routes SCIT above cerebellum', () => {
  const scit = SURGICAL_APPROACHES.find(({ id }) => id === 'supracerebellar-infratentorial')!
  const paramedianEntry = getActiveEntryRas(scit, 'scit-paramedian-linear', false)
  expect(paramedianEntry[0]).toBeGreaterThan(15)
  expect(paramedianEntry).not.toEqual(scit.defaultEntryRas)

  const target: RasPoint3D = [0, -32, 3]
  expect(getCorridorWaypointsRas(scit, scit.defaultEntryRas, target)).toEqual([
    scit.defaultEntryRas, [5, -90, -33], [6, -74, -9.5], [2, -55, -2.5], target,
  ])
  expect(getCorridorWaypointsRas(scit, paramedianEntry, target)).toEqual([
    paramedianEntry, [20, -90, -33], [16, -72, -13], [8, -54, -4], target,
  ])
  const leftEntry = getActiveEntryRas(scit, 'scit-paramedian-linear', true)
  expect(getCorridorWaypointsRas(scit, leftEntry, target, true)).toEqual([
    leftEntry, [-20, -90, -33], [-16, -72, -13], [-8, -54, -4], target,
  ])

  const endonasal = SURGICAL_APPROACHES.find(({ id }) => id === 'endoscopic-endonasal')!
  const nostrilEntry = getActiveEntryRas(endonasal, null, false)
  expect(nostrilEntry[1]).toBeGreaterThan(120)
  expect(getCorridorLengthMm(scit, scit.defaultEntryRas, [0, -32, 3], false))
    .toBeGreaterThan(distanceRasMm(scit.defaultEntryRas, [0, -32, 3]))
  expect(getCorridorLengthMm(endonasal, nostrilEntry, [0, 12, -15], false))
    .toBeGreaterThan(distanceRasMm(nostrilEntry, [0, 12, -15]))

  const pterional = SURGICAL_APPROACHES.find(({ id }) => id === 'pterional')!
  expect(getCorridorLengthMm(pterional, pterional.defaultEntryRas, [1, 19, -3], false))
    .toBeCloseTo(distanceRasMm(pterional.defaultEntryRas, [1, 19, -3]), 8)

  const trauma = SURGICAL_APPROACHES.find(({ id }) => id === 'trauma-hemispheric-flap')!
  for (const variantId of ['trauma-rqm', 'trauma-extended-rqm'] as const) {
    const variant = trauma.incisionVariants.find(({ id }) => id === variantId)!
    const rightEntry = getActiveEntryRas(trauma, variantId, false)
    const leftEntry = getActiveEntryRas(trauma, variantId, true)
    expect(rightEntry).toEqual(trauma.defaultEntryRas)
    expect(leftEntry).toEqual(variant.leftSideGeometry!.defaultEntryRas)
    const rightLen = getCorridorLengthMm(trauma, rightEntry, [58, -11, 29], false)
    const leftLen = getCorridorLengthMm(trauma, leftEntry, [-58, -11, 29], true)
    expect(rightLen).toBeGreaterThan(44)
    expect(Math.abs(rightLen - leftLen)).toBeLessThan(3)
  }
})

it.each(['supracerebellar-infratentorial', 'endoscopic-endonasal'])('samples %s at uniform arc-length ratios', (id) => {
  const approach = SURGICAL_APPROACHES.find((route) => route.id === id)!
  const entry = getActiveEntryRas(approach)
  const target: RasPoint3D = id === 'endoscopic-endonasal' ? [0, 8, -18] : [0, -31, 3]
  const path = sampleCorridorPath(approach, entry, target, false, 0.375)
  const curve = new CatmullRomCurve3(path.waypointsRas.map(world), false, 'centripetal')
  const tangent = curve.getTangentAt(0.375)
  expect(path.lengthMm).toBeCloseTo(curve.getLength() * 100, 10)
  expect(world(path.positionRas).distanceTo(curve.getPointAt(0.375))).toBeLessThan(1e-10)
  expect(world(path.tangentRas).normalize().dot(tangent)).toBeCloseTo(1, 10)
  expect(path.sampledPointsRas.length).toBeGreaterThan(path.waypointsRas.length)
  for (const [i, point] of path.sampledPointsRas.entries()) {
    expect(world(point).distanceTo(curve.getPointAt(i / (path.sampledPointsRas.length - 1)))).toBeLessThan(1e-10)
  }
  expect(world(sampleCorridorPath(approach, entry, target, false, 2).positionRas).distanceTo(world(target))).toBeLessThan(1e-10)
})

it('linearly samples a straight corridor and handles coincident endpoints', () => {
  const approach = SURGICAL_APPROACHES.find(({ id }) => id === 'pterional')!
  const entry: RasPoint3D = [0, 0, 0]
  const target: RasPoint3D = [0, 3, 4]
  expect(sampleCorridorPath(approach, entry, target, false, 0.5)).toEqual({
    waypointsRas: [entry, target], sampledPointsRas: [entry, target],
    positionRas: [0, 1.5, 2], tangentRas: [0, expect.closeTo(0.6), expect.closeTo(0.8)], lengthMm: 5,
  })
  expect(sampleCorridorPath(approach, entry, entry, false, 0.5)).toMatchObject({
    positionRas: entry, tangentRas: [0, 0, 0], lengthMm: 0,
  })
})
