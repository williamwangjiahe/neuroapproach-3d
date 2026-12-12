import { Line3, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import manifest from '../../public/assets/atlas/manifest.json'
import { ANATOMY_CATALOG, ANATOMY_LAYERS, CRANIOMETRIC_LANDMARKS, HAIRLINE_CONTOUR_RAS } from '../data/anatomyCatalog'
import { SURGICAL_APPROACHES, APPROACH_CATEGORIES } from '../data/approaches'
import { NEUROVASCULAR_SUBPARTS, subpartsById, subpartsByParentId } from '../data/neurovascularSubparts'
import { LESION_SCENARIOS } from '../data/scenarios'
import { RIBAS_SULCAL_KEYPOINTS } from '../data/sulcalKeypoints'
import type { BilingualText, RasPoint3D } from '../types/neuro'

const expectedScenarios = [
  'acoma-aneurysm', 'pcoma-mca-aneurysm', 'putaminal-ich', 'cerebellar-ich', 'sellar-tuberculum',
  'cpa-vestibular-schwannoma', 'petroclival-tentorial', 'parasagittal-falcine', 'pineal-posterior-3v',
  'cortical-sylvian-avm', 'trauma-sdh-malignant-mca', 'mvd-tn-hfs', 'foramen-magnum-ventral',
  'ventricular-trigone-colloid', 'insular-medial-temporal', 'medial-sphenoid-clinoid',
  'basilar-apex-aneurysm', 'trigeminal-schwannoma',
]
const expectedApproaches = [
  'pterional', 'orbitozygomatic', 'subfrontal', 'anterior-interhemispheric', 'transsylvian-insular',
  'transcortical-convexity', 'subtemporal-kawase', 'retrosigmoid', 'midline-suboccipital', 'far-lateral',
  'supracerebellar-infratentorial', 'endoscopic-endonasal', 'trauma-hemispheric-flap',
  'subtemporal', 'modified-subtemporal', 'lateral-supraorbital', 'modified-lateral-supraorbital',
]
const expectedVariants: Record<string, string[]> = {
  retrosigmoid: ['retrosigmoid-linear', 'retrosigmoid-c', 'retrosigmoid-lazy-s'],
  pterional: ['pterional-standard', 'pterional-mini'],
  'trauma-hemispheric-flap': ['trauma-rqm', 'trauma-extended-rqm'],
  subfrontal: ['subfrontal-unilateral', 'subfrontal-eyebrow', 'subfrontal-bicoronal'],
  'far-lateral': ['far-lateral-hockey', 'far-lateral-retroauricular', 'far-lateral-horseshoe'],
  subtemporal: ['subtemporal-horseshoe', 'subtemporal-linear', 'subtemporal-qmark'],
  'modified-subtemporal': ['mod-subtemporal-ext-qmark', 'mod-subtemporal-arch'],
  'subtemporal-kawase': ['kawase-qmark', 'kawase-horseshoe'],
  'lateral-supraorbital': ['lso-hernesniemi', 'lso-short-frontotemporal'],
  'modified-lateral-supraorbital': ['mlso-extended-hairline', 'mlso-eyebrow-lateral'],
  'endoscopic-endonasal': ['endonasal-natural'],
}
const expectedLandmarks = [
  'pterion', 'mccarty-keyhole', 'asterion', 'inion', 'nasion', 'ts-junction', 'mastoid-tip',
  'zygomatic-root', 'supraorbital-notch', 'bregma',
]
const structures = new Map(manifest.structures.map((entry) => [entry.id, entry]))
const approachIds = new Set(SURGICAL_APPROACHES.map(({ id }) => id))

function expectBilingual(text: BilingualText): void {
  expect(text.zh).toMatch(/[\u3400-\u9fff]/u)
  expect(text.en).toMatch(/[a-z]/i)
  expect(text.zh + text.en).not.toMatch(/[()（）]/u)
}

function expectWithinBounds(point: RasPoint3D, bounds: { min: number[]; max: number[] }, margin: number): void {
  expect(point).toHaveLength(3)
  point.forEach((value, axis) => {
    expect(Number.isFinite(value)).toBe(true)
    expect(value).toBeGreaterThanOrEqual(bounds.min[axis] - margin)
    expect(value).toBeLessThanOrEqual(bounds.max[axis] + margin)
  })
}

describe('clinical knowledge integrity', () => {
  it('exactly covers all 31 atlas structures, 17 approaches, 18 scenarios, and 10 landmarks', () => {
    expect(manifest.coordinateSystem).toBe('MNI152 RAS+ mm')
    expect(manifest.structures).toHaveLength(31)
    expect(structures.size).toBe(31)
    expect(structures.has('cn1_olfactory')).toBe(true)
    expect(ANATOMY_CATALOG.map(({ id }) => id).sort()).toEqual([...structures.keys()].sort())
    expect(SURGICAL_APPROACHES.map(({ id }) => id).sort()).toEqual([...expectedApproaches].sort())
    expect(LESION_SCENARIOS.map(({ id }) => id)).toEqual(expectedScenarios)
    expect(CRANIOMETRIC_LANDMARKS.map(({ id }) => id).sort()).toEqual([...expectedLandmarks].sort())
    expect(ANATOMY_LAYERS.map(({ id, defaultOpacity }) => [id, defaultOpacity])).toEqual([
      ['skin', 0.30], ['skull', 0.18], ['cervical_spine', 0.90], ['dura', 0.25], ['cortex', 0.45], ['deep', 1],
      ['posterior_fossa', 1], ['arteries', 1], ['veins', 1], ['cranial_nerves', 1],
    ])
    expect(ANATOMY_LAYERS.filter(({ id }) => id === 'skin' || id === 'cervical_spine')).toEqual([
      expect.objectContaining({ id: 'skin', defaultVisible: true, defaultOpacity: 0.30 }),
      expect.objectContaining({ id: 'cervical_spine', defaultVisible: true, defaultOpacity: 0.90 }),
    ])
    expect(ANATOMY_CATALOG).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'skin_head_neck', layer: 'skin' }),
      expect.objectContaining({ id: 'cervical_spine', layer: 'cervical_spine' }),
      expect.objectContaining({ id: 'skull_vault', defaultColor: '#A89A82' }),
      expect.objectContaining({ id: 'skull_base', defaultColor: '#96876F' }),
      expect.objectContaining({ id: 'cervical_spine', defaultColor: '#A4967E' }),
    ]))

    for (const structure of ANATOMY_CATALOG) {
      expect(structure).toMatchObject({
        layer: structures.get(structure.id)?.layer,
        defaultColor: structures.get(structure.id)?.defaultColor,
        defaultOpacity: structures.get(structure.id)?.defaultOpacity,
        boundsRas: structures.get(structure.id)?.boundsRas,
        centroidRas: structures.get(structure.id)?.centroidRas,
      })
      expectBilingual(structure.name)
    }
  })

  it('defines all incision variants and a compatible default', () => {
    const allIds = new Set<string>()
    const overrideIds: string[] = []
    for (const { id, incision, incisionVariants } of SURGICAL_APPROACHES) {
      if (expectedVariants[id]) expect(incisionVariants.map((variant) => variant.id)).toEqual(expectedVariants[id])
      else expect(incisionVariants).toHaveLength(2)
      const defaults = incisionVariants.filter(({ isDefault }) => isDefault)
      expect(defaults).toHaveLength(1)
      expect(defaults[0]).toMatchObject(incision)
      for (const variant of incisionVariants) {
        expect(allIds.has(variant.id)).toBe(false)
        allIds.add(variant.id)
        if (variant.craniotomyOverride) overrideIds.push(variant.id)
        expectBilingual(variant.name)
        expect(variant.description).toBeTruthy()
        for (const items of [variant.indications, variant.advantages, variant.limitations, variant.protectivePearls]) {
          expect(items.length).toBeGreaterThan(0)
        }
        if (id === 'endoscopic-endonasal') expect(variant.shape).toBe('endonasal')
      }
    }
    expect(allIds.size).toBe(37)
    expect(overrideIds).toEqual(expect.arrayContaining([
      'pterional-mini', 'mlso-eyebrow-lateral', 'subfrontal-eyebrow', 'subfrontal-bicoronal',
      'insular-posterior-qmark', 'subtemporal-linear', 'trauma-extended-rqm',
    ]))
    const minipterional = SURGICAL_APPROACHES.find(({ id }) => id === 'pterional')!.incisionVariants[1]
    expect(minipterional.shape).toBe('curvilinear')
    const mini = minipterional.pointsRas
    const lengthMm = mini.slice(1).reduce((sum, point, index) =>
      sum + Math.hypot(...point.map((value, axis) => value - mini[index][axis])), 0)
    expect(lengthMm).toBeGreaterThanOrEqual(60)
    expect(lengthMm).toBeLessThanOrEqual(88)
  })

  it('defines the supraorbital burr holes, default incisions, and a high eyebrow overlay', () => {
    const classic = SURGICAL_APPROACHES.find(({ id }) => id === 'lateral-supraorbital')!
    const modified = SURGICAL_APPROACHES.find(({ id }) => id === 'modified-lateral-supraorbital')!
    expect(classic.craniotomy.burrHolesRas).toHaveLength(1)
    expect(modified.craniotomy.burrHolesRas).toHaveLength(2)
    expect(classic.incisionVariants[0]).toMatchObject({ id: 'lso-hernesniemi', isDefault: true })
    expect(modified.incisionVariants[0]).toMatchObject({ id: 'mlso-extended-hairline', isDefault: true })
    const eyebrows = SURGICAL_APPROACHES.flatMap(({ incisionVariants }) =>
      incisionVariants.filter(({ shape }) => shape === 'eyebrow'))
    expect(eyebrows.map(({ id }) => id)).toEqual(['mlso-eyebrow-lateral', 'subfrontal-eyebrow'])
    for (const { pointsRas } of eyebrows) {
      expect(Math.min(...pointsRas.map(([x]) => x))).toBeGreaterThanOrEqual(30)
      for (const [, , z] of pointsRas) {
        expect(z).toBeGreaterThanOrEqual(-32)
        expect(z).toBeLessThanOrEqual(-20)
      }
    }
  })

  it('includes the basal drilling overlays on the designated approach and variant flaps', () => {
    const withDrilling = [
      'pterional-standard', 'pterional-mini', 'oz-frontotemporal', 'oz-hemicoronal',
      'lso-hernesniemi', 'lso-short-frontotemporal', 'mlso-extended-hairline',
      'mlso-eyebrow-lateral', 'subfrontal-unilateral', 'subfrontal-eyebrow', 'subtemporal-horseshoe', 'subtemporal-linear',
      'subtemporal-qmark', 'kawase-horseshoe', 'kawase-qmark', 'mod-subtemporal-ext-qmark',
      'mod-subtemporal-arch', 'insular-frontotemporal', 'insular-posterior-qmark',
      'retrosigmoid-linear', 'retrosigmoid-c', 'retrosigmoid-lazy-s',
      'far-lateral-hockey', 'far-lateral-horseshoe', 'far-lateral-retroauricular', 'trauma-rqm', 'trauma-extended-rqm',
    ]
    const variantIds = SURGICAL_APPROACHES.flatMap(({ incisionVariants, craniotomy }) =>
      incisionVariants.filter(({ craniotomyOverride }) =>
        (craniotomyOverride ?? craniotomy).boneDrillingRas?.length).map(({ id }) => id))
    expect(variantIds).toEqual(expect.arrayContaining(withDrilling))
  })

  it('defines a bilaterally symmetric hairline within the skin envelope', () => {
    const skin = structures.get('skin_head_neck')!.boundsRas
    expect(HAIRLINE_CONTOUR_RAS.length).toBeGreaterThanOrEqual(24)
    for (const point of HAIRLINE_CONTOUR_RAS) {
      expectWithinBounds(point, skin, 1.51)
      const [x, y, z] = point
      // A midline sample can match its own reflection within the tolerance.
      const mirroredDistance = Math.min(...HAIRLINE_CONTOUR_RAS.map(([otherX, otherY, otherZ]) =>
        Math.hypot(otherX + x, otherY - y, otherZ - z)))
      expect(mirroredDistance, `hairline sample [${point.join(', ')}]`).toBeLessThanOrEqual(2.0)
    }
  })

  it('keeps every burr hole within 0.5 mm of its closed bone flap rim', () => {
    const approaches = SURGICAL_APPROACHES.filter(({ id }) => id !== 'endoscopic-endonasal')
    expect(approaches).toHaveLength(16)
    const closest = new Vector3()
    for (const { id, craniotomy, incisionVariants } of approaches) {
      const craniotomies = [
        { label: 'default', ...craniotomy },
        ...incisionVariants.flatMap(({ id: variantId, craniotomyOverride }) =>
          craniotomyOverride ? [{ label: variantId, ...craniotomyOverride }] : []),
      ]
      for (const { label, boneFlapRas, burrHolesRas } of craniotomies) {
        const rim = boneFlapRas.map((point) => new Vector3(...point))
        const segments = rim.map((start, index) => new Line3(start, rim[(index + 1) % rim.length]))
        burrHolesRas.forEach((point, index) => {
          const hole = new Vector3(...point)
          const distance = Math.min(...segments.map((segment) => hole.distanceTo(
            segment.start.equals(segment.end) ? segment.start : segment.closestPointToPoint(hole, true, closest),
          )))
          expect(distance, `${id}/${label} burr hole ${index + 1}`).toBeLessThanOrEqual(0.5)
        })
      }
    }
  })

  it('preserves the specified burr-hole counts and anterior interhemispheric midline crossing', () => {
    const pterional = SURGICAL_APPROACHES.find(({ id }) => id === 'pterional')!
    const retrosigmoid = SURGICAL_APPROACHES.find(({ id }) => id === 'retrosigmoid')!
    const interhemispheric = SURGICAL_APPROACHES.find(({ id }) => id === 'anterior-interhemispheric')!

    expect(pterional.craniotomy.burrHolesRas).toHaveLength(2)
    expect(retrosigmoid.craniotomy.burrHolesRas).toHaveLength(1)
    const flapXs = interhemispheric.craniotomy.boneFlapRas.map(([x]) => x)
    expect(Math.min(...flapXs)).toBeLessThanOrEqual(-8)
    expect(Math.max(...flapXs)).toBeGreaterThan(0)
  })

  it('defines dedicated standard and extended five-hole hemispheric flaps bilaterally above the auricular root', () => {
    const trauma = SURGICAL_APPROACHES.find(({ id }) => id === 'trauma-hemispheric-flap')!
    const [standard, extended] = trauma.incisionVariants
    expect(standard).toMatchObject({ id: 'trauma-rqm', shape: 'question-mark', isDefault: true })
    expect(standard.craniotomyOverride).toBeUndefined()
    expect(standard.leftSideGeometry).toBeDefined()
    expect(extended).toMatchObject({ id: 'trauma-extended-rqm', shape: 'question-mark' })
    const override = extended.craniotomyOverride!
    expect(override).toBeDefined()
    expect(extended.leftSideGeometry).toBeDefined()
    expect(override.boneDrillingRas?.length).toBeGreaterThan(2)
    expectBilingual(override.boneDrillingLabel!)
    expect(override.sizeDescription).toBeTruthy()

    const extents = [trauma.craniotomy, override].map(({ boneFlapRas, burrHolesRas }) => {
      // The global rim-lock test also covers both of these sets of holes.
      expect(burrHolesRas).toHaveLength(5)
      for (const [x, y, z] of boneFlapRas) {
        expect(x).toBeGreaterThanOrEqual(16)
        expect(y >= 45 && z <= -40).toBe(false)
        if (y >= -33.65 && y <= 5.97) expect(z).toBeGreaterThanOrEqual(-29)
      }
      const ys = boneFlapRas.map(([, y]) => y)
      const zs = boneFlapRas.map(([, , z]) => z)
      return {
        ap: Math.max(...ys) - Math.min(...ys),
        vertical: Math.max(...zs) - Math.min(...zs),
        medialGap: Math.min(...boneFlapRas.map(([x]) => x)),
      }
    })
    const [baseSize, extendedSize] = extents
    expect(baseSize.ap).toBeGreaterThanOrEqual(160)
    expect(baseSize.ap).toBeLessThanOrEqual(175)
    expect(baseSize.vertical).toBeGreaterThanOrEqual(120)
    expect(extendedSize.ap - baseSize.ap).toBeGreaterThanOrEqual(12)
    expect(extendedSize.vertical - baseSize.vertical).toBeGreaterThanOrEqual(4)
    expect(baseSize.medialGap - extendedSize.medialGap).toBeGreaterThanOrEqual(4)

    const closest = new Vector3()
    for (const variant of [standard, extended]) {
      const left = variant.leftSideGeometry!
      expect(left.burrHolesRas).toHaveLength(5)
      expect(left.pointsRas.length).toBeGreaterThanOrEqual(24)
      expect(left.boneDrillingRas?.length).toBeGreaterThan(2)
      const rim = left.boneFlapRas.map((point) => new Vector3(...point))
      const segments = rim.map((start, index) => new Line3(start, rim[(index + 1) % rim.length]))
      for (const [x, y, z] of left.boneFlapRas) {
        expect(x).toBeLessThanOrEqual(-16)
        if (y >= -33.65 && y <= 5.97) expect(z).toBeGreaterThanOrEqual(-29)
      }
      for (const point of left.burrHolesRas) {
        const hole = new Vector3(...point)
        const distance = Math.min(...segments.map((segment) => hole.distanceTo(
          segment.start.equals(segment.end) ? segment.start : segment.closestPointToPoint(hole, true, closest),
        )))
        expect(distance).toBeLessThanOrEqual(0.5)
      }
    }
  })

  it('defines finite positive RAS reach volumes and anatomical limits for every approach', () => {
    for (const { reachEnvelope } of SURGICAL_APPROACHES) {
      const { coreRegions, extendedRegions, anatomicalLimits, typicalTargets, blindSpots } = reachEnvelope
      expect(coreRegions.length).toBeGreaterThan(0)
      expect(extendedRegions.length).toBeGreaterThan(0)
      expect(Object.values(anatomicalLimits).every((limit) => limit.length > 0)).toBe(true)
      expect(typicalTargets.length).toBeGreaterThan(0)
      expect(blindSpots.length).toBeGreaterThan(0)
      for (const { centerRas, radiiRasMm, rotationDeg } of [...coreRegions, ...extendedRegions]) {
        expectWithinBounds(centerRas, { min: [-80, -110, -85], max: [80, 85, 90] }, 0)
        expect(radiiRasMm).toHaveLength(3)
        expect(radiiRasMm.every((radius) => Number.isFinite(radius) && radius > 0)).toBe(true)
        if (rotationDeg) expect(rotationDeg.every(Number.isFinite)).toBe(true)
      }
    }
  })

  it('defines a bilingual surgical pose with finite angles for every approach', () => {
    const positions = ['supine', 'lateral', 'park-bench', 'prone', 'semi-sitting']
    for (const { surgicalPose: pose } of SURGICAL_APPROACHES) {
      expect(positions).toContain(pose.patientPosition)
      expectBilingual(pose.positionLabel)
      expect(pose.summary).toContain(pose.positionLabel.zh)
      expect(pose.baseEulerDeg).toHaveLength(3)
      for (const angle of [...pose.baseEulerDeg, pose.headTurnDeg, pose.headExtensionDeg, pose.headTiltDeg]) {
        expect(Number.isFinite(angle)).toBe(true)
        expect(Math.abs(angle)).toBeLessThanOrEqual(180)
      }
    }
    expect(new Set(SURGICAL_APPROACHES.map(({ surgicalPose }) => surgicalPose.patientPosition))).toEqual(new Set(positions))
  })

  it('gives every draft both authoritative citations and bilingual labels', () => {
    for (const item of [...LESION_SCENARIOS, ...SURGICAL_APPROACHES]) {
      expectBilingual(item.name)
      expect(item.reviewStatus).toBe('draft')
      const citations = item.references.filter(({ title, chapterOrTopic }) => title.trim() && chapterOrTopic.trim())
      expect(citations.map(({ source }) => source)).toEqual(expect.arrayContaining(['Rhoton', 'Neurosurgical Atlas']))
    }
    ANATOMY_LAYERS.forEach(({ label }) => expectBilingual(label))
    CRANIOMETRIC_LANDMARKS.forEach(({ name, description }) => {
      expectBilingual(name)
      expectBilingual(description)
    })
    LESION_SCENARIOS.forEach(({ region, recommendations }) => {
      expectBilingual(region)
      recommendations.forEach(({ targetOverrideLabel }) => {
        if (targetOverrideLabel) expectBilingual(targetOverrideLabel)
      })
    })
    SURGICAL_APPROACHES.forEach(({ shortName, positioning, reachEnvelope }) => {
      expectBilingual(shortName)
      expectBilingual(positioning.position)
      for (const region of [...reachEnvelope.coreRegions, ...reachEnvelope.extendedRegions]) {
        if (region.label) expectBilingual(region.label)
      }
    })
  })

  it('contains ranked, unique approach links with four atlas-linked stages per recommendation', () => {
    const linkedApproaches = new Set<string>()
    const ranks = ['primary', 'alternative', 'conditional']
    for (const scenario of LESION_SCENARIOS) {
      expect(scenario.lesionRadiusMm).toBeGreaterThan(0)
      expect(scenario.recommendations.length).toBeGreaterThanOrEqual(2)
      expect(scenario.recommendations.length).toBeLessThanOrEqual(4)
      expect(scenario.recommendations[0].rank).toBe('primary')
      expect(scenario.recommendations.filter(({ rank }) => rank === 'primary')).toHaveLength(1)
      const unique = new Set<string>()
      let previousRank = 0
      let previousScore = 100
      for (const { approachId, rank, score, corridorSteps } of scenario.recommendations) {
        expect(approachIds.has(approachId), scenario.id).toBe(true)
        expect(unique.has(approachId), scenario.id).toBe(false)
        unique.add(approachId)
        linkedApproaches.add(approachId)
        const rankIndex = ranks.indexOf(rank)
        expect(rankIndex).toBeGreaterThanOrEqual(previousRank)
        expect(score).toBeLessThanOrEqual(previousScore)
        expect(score).toBeGreaterThanOrEqual(0)
        previousRank = rankIndex
        previousScore = score
        expect(corridorSteps.map(({ depthRatio }) => depthRatio)).toEqual([0.15, 0.4, 0.7, 0.95])
        expect(corridorSteps.map(({ stepNumber }) => stepNumber)).toEqual([1, 2, 3, 4])
        for (const { visibleStructures, structuresAtRisk, phase } of corridorSteps) {
          expectBilingual(phase)
          expect(visibleStructures.length).toBeGreaterThan(0)
          expect(structuresAtRisk.length).toBeGreaterThan(0)
          for (const id of [...visibleStructures, ...structuresAtRisk]) {
            expect(structures.has(id), `${scenario.id}/${approachId}: ${id}`).toBe(true)
          }
        }
      }
    }
    expect(linkedApproaches).toEqual(approachIds)
  })

  it('checks skull overlay and nasal access coordinates against their atlas envelopes', () => {
    const vault = structures.get('skull_vault')!.boundsRas
    const base = structures.get('skull_base')!.boundsRas
    const skull = {
      min: vault.min.map((value, axis) => Math.min(value, base.min[axis])),
      max: vault.max.map((value, axis) => Math.max(value, base.max[axis])),
    }
    const skin = structures.get('skin_head_neck')!.boundsRas
    CRANIOMETRIC_LANDMARKS.forEach(({ ras }) => expectWithinBounds(ras, skull, 0.51))
    for (const { id, incisionVariants, craniotomy, defaultEntryRas } of SURGICAL_APPROACHES) {
      expect(craniotomy.landmarkIds.every((landmark) => expectedLandmarks.includes(landmark))).toBe(true)
      expectWithinBounds(defaultEntryRas, skull, 0.51)
      const craniotomies = [craniotomy, ...incisionVariants.flatMap(({ craniotomyOverride }) =>
        craniotomyOverride ? [craniotomyOverride] : [])]
      for (const { boneDrillingRas, boneDrillingLabel } of craniotomies) {
        expect(Boolean(boneDrillingRas)).toBe(Boolean(boneDrillingLabel))
        if (boneDrillingRas && boneDrillingLabel) {
          expectBilingual(boneDrillingLabel)
          expect(boneDrillingRas.length).toBeGreaterThanOrEqual(16)
          expect(boneDrillingRas.length).toBeLessThanOrEqual(32)
          boneDrillingRas.forEach((point, index) => {
            expectWithinBounds(point, skull, 0.56)
            expect(point).not.toEqual(boneDrillingRas[(index + 1) % boneDrillingRas.length])
          })
        }
      }
      for (const { pointsRas, secondaryPointsRas, craniotomyOverride } of incisionVariants) {
        expect(pointsRas.length).toBeGreaterThanOrEqual(3)
        for (const limb of [pointsRas, ...(secondaryPointsRas ? [secondaryPointsRas] : [])]) {
          limb.forEach((point, index) => {
            expectWithinBounds(point, skin, 1.51)
            const [x, y, z] = point
            expect(Math.abs(x) > 65 && y >= -35.5 && y <= 4.5 && z >= -95.5 && z <= -28).toBe(false)
            if (index > 0) expect(Math.hypot(...point.map((value, axis) => value - limb[index - 1][axis]))).toBeLessThanOrEqual(7)
          })
        }
        if (craniotomyOverride) {
          const { boneFlapRas, burrHolesRas, sizeDescription } = craniotomyOverride
          expect(boneFlapRas.length).toBeGreaterThanOrEqual(24)
          expect(boneFlapRas.length).toBeLessThanOrEqual(44)
          expect(burrHolesRas.length).toBeGreaterThanOrEqual(1)
          expect(sizeDescription).toMatch(/[\u3400-\u9fff]/u)
          for (const point of [...boneFlapRas, ...burrHolesRas]) expectWithinBounds(point, skull, 0.51)
        }
      }
      if (id === 'endoscopic-endonasal') {
        expect(craniotomy.boneFlapRas).toEqual([])
        expect(craniotomy.burrHolesRas).toEqual([])
        for (const point of incisionVariants[0].pointsRas) {
          expectWithinBounds(point, { min: [-7, 135, -91], max: [7, 139, -89] }, 1.51)
        }
        expectWithinBounds(defaultEntryRas, { min: [-2, 88, -96], max: [2, 106, -77] }, 0.51)
      } else {
        const flap = craniotomy.boneFlapRas
        expect(flap.length).toBeGreaterThanOrEqual(24)
        expect(flap.length).toBeLessThanOrEqual(44)
        flap.forEach((point, index) => {
          expect(point).not.toEqual(flap[(index + 1) % flap.length])
        })
        expect(craniotomy.burrHolesRas.length).toBeGreaterThanOrEqual(1)
        for (const point of [...craniotomy.boneFlapRas, ...craniotomy.burrHolesRas]) {
          expectWithinBounds(point, skull, 0.51)
        }
      }
    }
    LESION_SCENARIOS.forEach(({ lesionCenterRas }) => expectWithinBounds(lesionCenterRas, skull, 0))
  })

  it.each([
    ['acoma-aneurysm', 'alternative', 'conditional'],
    ['pcoma-mca-aneurysm', 'alternative', 'conditional'],
    ['sellar-tuberculum', 'conditional', 'alternative'],
    ['medial-sphenoid-clinoid', 'conditional', 'alternative'],
  ])('assigns both supraorbital ranks for %s', (scenarioId, classicRank, modifiedRank) => {
    const { recommendations } = LESION_SCENARIOS.find(({ id }) => id === scenarioId)!
    expect(recommendations).toEqual(expect.arrayContaining([
      expect.objectContaining({ approachId: 'lateral-supraorbital', rank: classicRank }),
      expect.objectContaining({ approachId: 'modified-lateral-supraorbital', rank: modifiedRank }),
    ]))
  })

  it('includes the specified new teaching comparisons and lesion geometry', () => {
    const [basilar, trigeminal] = LESION_SCENARIOS.slice(-2)
    expect(basilar).toMatchObject({ id: 'basilar-apex-aneurysm', lesionCenterRas: [0, -14, -15], lesionRadiusMm: 5, category: 'aneurysm' })
    expect(basilar.recommendations.map(({ approachId, rank }) => [approachId, rank])).toEqual([
      ['modified-subtemporal', 'primary'], ['subtemporal', 'alternative'], ['orbitozygomatic', 'alternative'],
    ])
    expect(trigeminal).toMatchObject({ id: 'trigeminal-schwannoma', lesionCenterRas: [22, -14, -28], lesionRadiusMm: 14, category: 'tumor' })
    expect(trigeminal.recommendations.map(({ approachId, rank }) => [approachId, rank])).toEqual([
      ['modified-subtemporal', 'primary'], ['subtemporal-kawase', 'alternative'],
      ['subtemporal', 'conditional'], ['retrosigmoid', 'conditional'],
    ])
    expect(LESION_SCENARIOS.find(({ id }) => id === 'petroclival-tentorial')!.recommendations)
      .toContainEqual(expect.objectContaining({ approachId: 'modified-subtemporal', rank: 'alternative' }))
  })

  it('validates Ribas sulcal keypoints, aneurysm dome axes, and bilingual rules without parentheses', () => {
    expect(RIBAS_SULCAL_KEYPOINTS).toHaveLength(7)
    expect(RIBAS_SULCAL_KEYPOINTS.map(({ code }) => code)).toEqual(['ASyP', 'IFSp', 'SFSp', 'SRP', 'IRP', 'IPSp', 'PSqP'])
    expect(RIBAS_SULCAL_KEYPOINTS.find(({ code }) => code === 'SRP')?.name.en).toBe('Superior Rolandic point')
    const cortexRight = structures.get('cortex_right')!.boundsRas
    for (const kp of RIBAS_SULCAL_KEYPOINTS) {
      expectBilingual(kp.name)
      expectWithinBounds(kp.ras, cortexRight, 10)
      expect(kp.skullReference.length).toBeGreaterThan(4)
      expect(kp.clinicalSignificance.length).toBeGreaterThan(8)
    }
    const acoma = LESION_SCENARIOS.find(({ id }) => id === 'acoma-aneurysm')!
    expect(acoma.domeDirectionRas).toBeDefined()
    expect(acoma.domeDirectionRas![2]).toBeGreaterThan(0.8)
    const bicoronal = SURGICAL_APPROACHES.find(({ id }) => id === 'subfrontal')!
      .incisionVariants.find(({ id }) => id === 'subfrontal-bicoronal')!
    expect(bicoronal.variantDuralOpening).toContain('双侧')
  })

  it('covers all 194 neurovascular, cortical lobe, brainstem, deep anatomy, and cervical subparts without parentheses', () => {
    expect(NEUROVASCULAR_SUBPARTS).toHaveLength(194)
    expect(subpartsById.size).toBe(194)
    const subdividedParents = new Set([
      ...ANATOMY_CATALOG.filter(({ layer }) => ['arteries', 'veins', 'cranial_nerves'].includes(layer)).map(({ id }) => id),
      'cortex_left',
      'cortex_right',
      'brainstem',
      'ventricles',
      'basal_ganglia_left',
      'basal_ganglia_right',
      'thalamus_left',
      'thalamus_right',
      'hippocampus_left',
      'hippocampus_right',
      'corpus_callosum',
      'pituitary_sella',
      'cerebellum',
      'dura_falx_tentorium',
      'cervical_spine',
    ])
    expect(subpartsByParentId.size).toBe(subdividedParents.size)
    const rawKeys = new Set<string>()
    for (const part of NEUROVASCULAR_SUBPARTS) {
      expect(subdividedParents.has(part.parentId), part.partId).toBe(true)
      expect(structures.has(part.parentId), part.partId).toBe(true)
      expectBilingual(part.name)
      expect(part.clinicalNote.length).toBeGreaterThan(10)
      const key = `${part.parentId}::${part.rawNodeName}`
      expect(rawKeys.has(key), key).toBe(false)
      rawKeys.add(key)
      const mirror = subpartsById.get(part.mirrorPartId)
      expect(mirror, part.partId).toBeDefined()
      if (part.side === 'midline') {
        expect(mirror!.partId).toBe(part.partId)
      } else {
        expect(mirror!.mirrorPartId).toBe(part.partId)
        expect(mirror!.side).toBe(part.side === 'left' ? 'right' : 'left')
      }
    }

    for (const expectedPartId of [
      'arteries_willis_anterior::right-recurrent-artery-of-heubner',
      'arteries_willis_anterior::left-recurrent-artery-of-heubner',
      'arteries_mca_right::right-medial-lenticulostriate-artery',
      'arteries_mca_right::right-lateral-lenticulostriate-artery',
      'arteries_mca_left::left-medial-lenticulostriate-artery',
      'arteries_mca_left::left-lateral-lenticulostriate-artery',
      'cortex_right::right-frontal-lobe',
      'cortex_right::right-parietal-lobe',
      'cortex_right::right-temporal-lobe',
      'cortex_right::right-occipital-lobe',
      'cortex_right::right-insular-lobe',
      'cortex_right::right-limbic-lobe',
      'cortex_left::left-frontal-lobe',
      'brainstem::midbrain',
      'brainstem::pons',
      'brainstem::medulla',
      'brainstem::upper-cervical-spinal-cord',
      'basal_ganglia_right::caudate',
      'basal_ganglia_right::putamen',
      'basal_ganglia_right::pallidum',
      'basal_ganglia_left::caudate',
      'thalamus_right::anterior-thalamus',
      'thalamus_right::dorsomedial-and-central-thalamus',
      'thalamus_right::pulvinar',
      'thalamus_left::pulvinar',
      'cervical_spine::c1-atlas',
      'cervical_spine::c2-axis',
      'cervical_spine::c4-c5-intervertebral-disc',
      'hippocampus_right::hippocampus',
      'hippocampus_right::amygdala',
      'ventricles::right-lateral-ventricle',
      'ventricles::right-temporal-horn',
      'ventricles::third-ventricle',
      'ventricles::cerebral-aqueduct',
      'ventricles::fourth-ventricle',
      'corpus_callosum::corpus-callosum-rostrum-genu-body-and-splenium',
      'corpus_callosum::right-fornix',
      'pituitary_sella::pituitary-gland',
      'pituitary_sella::infundibulum',
      'cerebellum::right-cerebellum',
      'cerebellum::vermis-cerebellum',
      'dura_falx_tentorium::falx-cerebri',
      'dura_falx_tentorium::tentorium-cerebelli',
      'dura_falx_tentorium::falx-cerebelli',
      'dura_falx_tentorium::diaphragma-sellae',
      'dura_falx_tentorium::clival-dura',
      'dura_falx_tentorium::left-cavernous-sinus-dural-wall',
      'dura_falx_tentorium::right-cavernous-sinus-dural-wall',
      'dura_falx_tentorium::left-meckel-cave-dura',
      'dura_falx_tentorium::right-meckel-cave-dura',
    ]) {
      expect(subpartsById.has(expectedPartId), expectedPartId).toBe(true)
    }

    expect(Object.keys(APPROACH_CATEGORIES)).toHaveLength(12)
    for (const meta of Object.values(APPROACH_CATEGORIES)) {
      expectBilingual(meta.name)
      for (const alias of meta.aliases ?? []) {
        expect(alias).not.toMatch(/[()（）]/u)
      }
    }
    for (const approach of SURGICAL_APPROACHES) {
      expect(APPROACH_CATEGORIES[approach.category], approach.id).toBeDefined()
      for (const alias of approach.aliases ?? []) {
        expect(alias).not.toMatch(/[()（）]/u)
      }
    }
    const insularScenario = LESION_SCENARIOS.find(({ id }) => id === 'insular-medial-temporal')!
    expect(insularScenario.recommendations.some(({ approachId }) => approachId === 'subtemporal')).toBe(true)
    expect(insularScenario.recommendations.some(({ approachId }) => approachId === 'subtemporal-kawase')).toBe(false)
  })
})
