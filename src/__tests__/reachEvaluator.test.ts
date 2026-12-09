import { describe, expect, it } from 'vitest'
import { SURGICAL_APPROACHES } from '../data/approaches'
import { LESION_SCENARIOS } from '../data/scenarios'
import { compareApproachCoverage, evaluateApproachCoverage } from '../engine/reachEvaluator'
import type { RasPoint3D, ReachRegionPrimitive } from '../types/neuro'

const approach = (id: string) => SURGICAL_APPROACHES.find((item) => item.id === id)!
const scenario = (id: string) => LESION_SCENARIOS.find((item) => item.id === id)!
const sphere = (centerRas: RasPoint3D, radiusMm: number) => ({ centerRas, radiusMm })

function withRegions(coreRegions: ReachRegionPrimitive[], extendedRegions: ReachRegionPrimitive[] = []) {
  const template = approach('pterional')
  return { ...template, reachEnvelope: { ...template.reachEnvelope, coreRegions, extendedRegions } }
}

describe('surgical reach evaluation', () => {
  it('ranks modified subtemporal above classic subtemporal for the dumbbell schwannoma', () => {
    const lesion = scenario('trigeminal-schwannoma')
    const routes = [approach('subtemporal'), approach('modified-subtemporal')]
    const [modified, classic] = compareApproachCoverage(routes, lesion)
    expect(modified.approachId).toBe('modified-subtemporal')
    expect(modified.coreCoveragePct).toBeGreaterThan(classic.coreCoveragePct)
    expect(modified.totalCoveragePct).toBeGreaterThan(classic.totalCoveragePct)
    expect(modified.summary).toContain('核心覆盖')
    expect(compareApproachCoverage(routes, lesion)).toEqual([modified, classic])
  })

  it('models a larger clinoidal reach for modified LSO and full AComA coverage for both LSO routes', () => {
    const classic = approach('lateral-supraorbital')
    const modified = approach('modified-lateral-supraorbital')
    const clinoid = scenario('medial-sphenoid-clinoid')
    const classicCoverage = evaluateApproachCoverage(classic, clinoid)
    const modifiedCoverage = evaluateApproachCoverage(modified, clinoid)
    expect(modifiedCoverage.coreCoveragePct).toBeGreaterThan(classicCoverage.coreCoveragePct)
    expect(modifiedCoverage.totalCoveragePct).toBeGreaterThanOrEqual(classicCoverage.totalCoveragePct)
    const acoma = scenario('acoma-aneurysm')
    for (const route of [classic, modified]) {
      expect(evaluateApproachCoverage(route, acoma)).toMatchObject({ coreCoveragePct: 100, totalCoveragePct: 100, status: 'full' })
    }
  })

  it('covers the CPA via retrosigmoid and the sellar lesion via endonasal', () => {
    const cpa = scenario('cpa-vestibular-schwannoma')
    expect(evaluateApproachCoverage(approach('retrosigmoid'), cpa).totalCoveragePct).toBe(100)
    expect(evaluateApproachCoverage(approach('pterional'), cpa)).toMatchObject({
      coreCoveragePct: 0, totalCoveragePct: 0, status: 'uncovered',
    })
    expect(evaluateApproachCoverage(approach('endoscopic-endonasal'), scenario('sellar-tuberculum'))).toMatchObject({
      coreCoveragePct: 100, totalCoveragePct: 100, status: 'full', uncoveredDirections: [],
    })
  })

  it('samples by volume and combines core and extended ellipsoids without double counting', () => {
    const center: RasPoint3D = [0, 0, 0]
    const core: ReachRegionPrimitive = { centerRas: center, radiiRasMm: [5, 5, 5] }
    const extension: ReachRegionPrimitive = { centerRas: center, radiiRasMm: [8, 8, 8] }
    const route = withRegions([core], [core, extension])
    const partial = evaluateApproachCoverage(route, sphere(center, 10))
    expect(partial).toMatchObject({ coreCoveragePct: 12.5, totalCoveragePct: 51.3, status: 'partial' })
    expect(partial.uncoveredDirections).toHaveLength(6)
    expect(evaluateApproachCoverage(route, sphere(center, 8))).toMatchObject({
      status: 'extended', totalCoveragePct: 100, uncoveredDirections: [],
    })
  })

  it('applies ellipsoid orientation and reflects the whole region for the opposite side', () => {
    const route = withRegions([{ centerRas: [10, 20, 30], radiiRasMm: [10, 2, 2], rotationDeg: [0, 0, 90] }])
    expect(evaluateApproachCoverage(route, sphere([10, 28, 30], 0)).status).toBe('full')
    expect(evaluateApproachCoverage(route, sphere([18, 20, 30], 0)).status).toBe('uncovered')
    const right = evaluateApproachCoverage(route, sphere([10, 28, 30], 1))
    const left = evaluateApproachCoverage(route, sphere([-10, 28, 30], 1), true)
    expect(left).toEqual(right)
    expect(evaluateApproachCoverage(route, sphere([-10, 28, 30], 1)).status).toBe('uncovered')
    expect(() => evaluateApproachCoverage(route, sphere([0, NaN, 0], 1))).toThrow(RangeError)
    expect(() => evaluateApproachCoverage(route, sphere([0, 0, 0], -1))).toThrow(RangeError)
  })

  it('catches thin spherical shell misses via deterministic boundary probes', () => {
    const core: ReachRegionPrimitive = { centerRas: [0, 0, 0], radiiRasMm: [10, 10, 10] }
    const route = withRegions([core])
    const result = evaluateApproachCoverage(route, sphere([0, 0, 0], 10.005))
    expect(result.status).not.toBe('full')
    expect(result.coreCoveragePct).toBeLessThan(100)
    expect(result.uncoveredDirections.length).toBeGreaterThan(0)
  })

  it('keeps coverage bounded and sorted across all 17 approaches and 18 scenarios', () => {
    for (const lesion of LESION_SCENARIOS) {
      const primary = approach(lesion.recommendations[0].approachId)
      const primaryCov = evaluateApproachCoverage(primary, lesion, lesion.lesionCenterRas[0] < 0)
      expect(primaryCov.totalCoveragePct).toBe(100)
      const ordered = compareApproachCoverage(SURGICAL_APPROACHES, lesion, lesion.lesionCenterRas[0] < 0)
      expect(ordered).toHaveLength(17)
      let previousTotal = 100
      for (const { coreCoveragePct, totalCoveragePct } of ordered) {
        expect(coreCoveragePct).toBeGreaterThanOrEqual(0)
        expect(coreCoveragePct).toBeLessThanOrEqual(totalCoveragePct)
        expect(totalCoveragePct).toBeLessThanOrEqual(previousTotal)
        previousTotal = totalCoveragePct
      }
    }
  })
})
