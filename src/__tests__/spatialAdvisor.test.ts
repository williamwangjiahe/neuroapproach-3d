import { describe, expect, it } from 'vitest'
import manifest from '../../public/assets/atlas/manifest.json'
import { getActiveEntryRas, getCorridorLengthMm } from '../components/viewport/surgicalGeometry'
import { SURGICAL_APPROACHES } from '../data/approaches'
import { evaluateFreeLesion } from '../engine/spatialAdvisor'
import type { LesionCategory, RasPoint3D } from '../types/neuro'
import { distanceRasMm } from '../utils/coordinates'

const classicCases: {
  label: string
  ras: RasPoint3D
  radius: number
  category: LesionCategory
  region: string
  primary: string
  inTopThree: string
  nearby: string
}[] = [
  { label: 'AComA', ras: [1, 19, -3], radius: 4, category: 'aneurysm', region: 'anterior-willis',
    primary: 'pterional', inTopThree: 'orbitozygomatic', nearby: 'arteries_willis_anterior' },
  { label: 'putamen', ras: [27, -1, 3], radius: 19, category: 'hemorrhage', region: 'basal-ganglia',
    primary: 'transsylvian-insular', inTopThree: 'transcortical-convexity', nearby: 'basal_ganglia_right' },
  { label: 'CPA', ras: [35, -37, -39], radius: 7, category: 'functional', region: 'cpa',
    primary: 'retrosigmoid', inTopThree: 'subtemporal-kawase', nearby: 'cn7_8_cpa' },
  { label: 'sella', ras: [0, 8, -18], radius: 8, category: 'tumor', region: 'sellar',
    primary: 'endoscopic-endonasal', inTopThree: 'subfrontal', nearby: 'pituitary_sella' },
  { label: 'foramen magnum', ras: [7, -35, -66], radius: 13, category: 'tumor', region: 'foramen-magnum',
    primary: 'far-lateral', inTopThree: 'midline-suboccipital', nearby: 'cn9_12_lower' },
  { label: 'pineal', ras: [0, -31, 3], radius: 10, category: 'tumor', region: 'pineal',
    primary: 'supracerebellar-infratentorial', inTopThree: 'midline-suboccipital', nearby: 'veins_deep_galen' },
  { label: 'trauma', ras: [58, -11, 29], radius: 39, category: 'trauma', region: 'convexity',
    primary: 'trauma-hemispheric-flap', inTopThree: 'transcortical-convexity', nearby: 'arteries_mca_right' },
  { label: 'cerebellum', ras: [15, -64, -36], radius: 18, category: 'hemorrhage', region: 'cerebellar',
    primary: 'midline-suboccipital', inTopThree: 'retrosigmoid', nearby: 'cerebellum' },
  { label: 'basilar apex', ras: [0, -14, -15], radius: 5, category: 'aneurysm', region: 'basilar-apex',
    primary: 'modified-subtemporal', inTopThree: 'subtemporal', nearby: 'arteries_posterior' },
  { label: 'Meckel’s cave', ras: [18, -14, -22], radius: 14, category: 'tumor', region: 'meckel-cave',
    primary: 'modified-subtemporal', inTopThree: 'subtemporal-kawase', nearby: 'cn5_trigeminal' },
]

const manifestIds = new Set(manifest.structures.map(({ id }) => id))

describe('free lesion spatial advisor', () => {
  it.each(classicCases)('ranks expected routes for $label', ({
    ras, radius, category, region, primary, inTopThree, nearby,
  }) => {
    const result = evaluateFreeLesion(ras, radius, category)
    expect(result.regionId).toBe(region)
    expect(result.recommendations.map(({ rank }) => rank)).toEqual(['primary', 'alternative', 'conditional'])
    expect(result.recommendations[0].approachId).toBe(primary)
    expect(result.recommendations.map(({ approachId }) => approachId)).toContain(inTopThree)
    expect(result.nearestStructures).toHaveLength(5)
    expect(result.nearestStructures.map(({ structureId }) => structureId)).toContain(nearby)

    for (const approach of result.recommendations) {
      expect(approach.score).toBeGreaterThanOrEqual(0)
      expect(approach.score).toBeLessThanOrEqual(100)
      expect(approach.corridorLengthMm).toBeGreaterThan(0)
      expect(Object.values(approach.clearanceMm).every((value) => Number.isFinite(value) && value >= 0)).toBe(true)
      expect(approach.rationale).toMatch(/毫米/)
      expect(approach.rationale).toMatch(/总覆盖 \d/)
    }

    let previousDistance = 0
    for (const risk of result.nearestStructures) {
      expect(manifestIds.has(risk.structureId)).toBe(true)
      expect(Number.isFinite(risk.distanceMm)).toBe(true)
      expect(risk.distanceMm).toBeGreaterThanOrEqual(previousDistance)
      expect(risk.edgeDistanceMm).toBe(Math.max(0, risk.distanceMm - radius))
      previousDistance = risk.distanceMm
    }
    expect(evaluateFreeLesion(ras, radius, category)).toEqual(result)
  })

  it('ranks supraorbital routes for anterior circulation and clinoidal targets', () => {
    const acoma = evaluateFreeLesion([1, 19, -3], 4, 'aneurysm')
    expect(acoma.recommendations).toContainEqual(expect.objectContaining({
      approachId: 'lateral-supraorbital', rationale: expect.stringContaining('额外侧小骨窗'),
    }))

    const right = evaluateFreeLesion([17, 13, -21], 15, 'tumor')
    const left = evaluateFreeLesion([-17, 13, -21], 15, 'tumor')
    expect(right.regionId).toBe('paraclinoid')
    expect(left.regionId).toBe(right.regionId)
    const rightModified = right.recommendations.find(({ approachId }) => approachId === 'modified-lateral-supraorbital')
    expect(rightModified).toBeDefined()
    expect(left.recommendations).toContainEqual(expect.objectContaining({
      approachId: 'modified-lateral-supraorbital',
      entryRas: [-rightModified!.entryRas[0], ...rightModified!.entryRas.slice(1)],
    }))
  })

  it('mirrors a lateral entry and uses the matching hemispheric risks', () => {
    const right = evaluateFreeLesion([27, -1, 3], 19, 'hemorrhage')
    const left = evaluateFreeLesion([-27, -1, 3], 19, 'hemorrhage')
    expect(left.regionId).toBe(right.regionId)
    expect(left.recommendations[0].approachId).toBe(right.recommendations[0].approachId)
    expect(left.recommendations[0].entryRas[0]).toBe(-right.recommendations[0].entryRas[0])
    expect(left.nearestStructures.map(({ structureId }) => structureId)).toContain('basal_ganglia_left')
  })

  it('uses the radius in clearance calculations and rejects invalid inputs', () => {
    const ras: RasPoint3D = [0, 10, -20]
    const small = evaluateFreeLesion(ras, 1, 'tumor')
    const large = evaluateFreeLesion(ras, 20, 'tumor')
    expect(small.recommendations[0].clearanceMm.opticChiasm).toBeLessThan(
      large.recommendations[0].clearanceMm.opticChiasm,
    )
    expect(() => evaluateFreeLesion([NaN, 0, 0], 5, 'tumor')).toThrow(RangeError)
    expect(() => evaluateFreeLesion(ras, -1, 'tumor')).toThrow(RangeError)
  })

  it('uses continuous polylines for dural sinuses/Labbé vein and flags outside-cranium coordinates', () => {
    const sss = evaluateFreeLesion([0, 48, 60], 5, 'tumor')
    expect(sss.nearestStructures[0].structureId).toBe('veins_dural_sinuses')
    expect(sss.nearestStructures[0].distanceMm).toBeLessThan(2)
    expect(sss.recommendations[0].clearanceMm.duralSinuses).toBeLessThan(3)

    const labbe = evaluateFreeLesion([72, -39, -10], 5, 'tumor')
    expect(labbe.nearestStructures[0].structureId).toBe('veins_dural_sinuses')
    expect(labbe.nearestStructures[0].distanceMm).toBeLessThan(2)

    const outside = evaluateFreeLesion([80, 85, 90], 5, 'tumor')
    expect(outside.isOutsideCranium).toBe(true)
    expect(outside.interpretation).toContain('标准图谱颅腔外')

    const olfactory = evaluateFreeLesion([9, 24, -26], 4, 'tumor')
    expect(olfactory.nearestStructures[0].structureId).toBe('cn1_olfactory')
    expect(olfactory.nearestStructures[0].distanceMm).toBeLessThan(0.5)
  })

  it('uses independent bilateral optic nerve lines and reports distance provenance', () => {
    const opticDistance = (x: number) => evaluateFreeLesion([x, 21, -16], 2, 'tumor')
      .nearestStructures.find(({ structureId }) => structureId === 'cn2_optic')
    const right = opticDistance(11)
    const left = opticDistance(-11)
    expect(right).toMatchObject({ distanceSource: 'centerline' })
    expect(right!.distanceMm).toBe(left!.distanceMm)
    expect(right!.distanceMm).toBeCloseTo(4.1, 1)

    const sella = evaluateFreeLesion([0, 8, -18], 8, 'tumor')
    expect(sella.nearestStructures).toContainEqual(expect.objectContaining({
      structureId: 'pituitary_sella', distanceSource: 'centroid',
    }))
    const aica = evaluateFreeLesion([18.5, -17, -39.2], 2, 'functional')
    expect(aica.nearestStructures).toContainEqual(expect.objectContaining({
      structureId: 'arteries_posterior', distanceMm: 0, distanceSource: 'centerline',
    }))
  })

  it.each([
    { ras: [0, 8, -18], radius: 8, approachId: 'endoscopic-endonasal' },
    { ras: [0, -31, 3], radius: 10, approachId: 'supracerebellar-infratentorial' },
  ] satisfies { ras: RasPoint3D; radius: number; approachId: string }[])(
    'scores $approachId using its viewport entry and curved length', ({ ras, radius, approachId }) => {
      const approach = SURGICAL_APPROACHES.find(({ id }) => id === approachId)!
      const entry = getActiveEntryRas(approach, null, false)
      const route = evaluateFreeLesion(ras, radius, 'tumor').recommendations[0]
      expect(route.approachId).toBe(approachId)
      expect(route.entryRas).toEqual(entry)
      expect(route.corridorLengthMm).toBeCloseTo(getCorridorLengthMm(approach, entry, ras))
      expect(route.corridorLengthMm).toBeGreaterThan(distanceRasMm(entry, ras))
      if (approachId === 'endoscopic-endonasal') {
        expect(entry).toEqual([0, 128, -90])
      } else {
        expect(route.clearanceMm.duralSinuses).toBeCloseTo(1.65, 1)
        expect(route.clearanceMm.brainstem).toBeCloseTo(13.79, 1)
      }
    },
  )

  it.each([18.1, -18.1])('ranks retrosigmoid first for CN V REZ MVD at RAS x=%s', (x) => {
    const result = evaluateFreeLesion([x, -20.3, -29], 5, 'functional')
    expect(result.recommendations[0].approachId).toBe('retrosigmoid')
  })
})
