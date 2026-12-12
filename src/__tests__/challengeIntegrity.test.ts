import { describe, expect, it } from 'vitest'
import { ANATOMY_CATALOG } from '../data/anatomyCatalog'
import { SURGICAL_APPROACHES } from '../data/approaches'
import {
  CHALLENGE_DOMAIN_LABELS,
  CHALLENGE_QUESTIONS,
  challengeQuestionsById,
} from '../data/challengeQuestions'
import { subpartsById } from '../data/neurovascularSubparts'
import { LESION_SCENARIOS } from '../data/scenarios'
import type { BilingualText } from '../types/neuro'

const scenarioIds = new Set(LESION_SCENARIOS.map((item) => item.id))
const approachIds = new Set(SURGICAL_APPROACHES.map((item) => item.id))
const structureIds = new Set(ANATOMY_CATALOG.map((item) => item.id))

function expectBilingualStrict(text: BilingualText, context: string): void {
  expect(text.zh, context).toMatch(/[\u3400-\u9fff]/u)
  expect(text.en, context).toMatch(/[a-z]/i)
  expect(text.zh + text.en, context).not.toMatch(/[()（）]/u)
}

describe('challenge question bank integrity', () => {
  it('contains 40 valid, unique bilingual neurosurgical questions without parentheses', () => {
    expect(CHALLENGE_QUESTIONS).toHaveLength(40)
    expect(challengeQuestionsById.size).toBe(40)

    for (const label of Object.values(CHALLENGE_DOMAIN_LABELS)) {
      expectBilingualStrict(label, 'domain label')
    }

    let singleCount = 0
    let booleanCount = 0
    let linkedCount = 0

    for (const q of CHALLENGE_QUESTIONS) {
      expectBilingualStrict(q.prompt, `${q.id} prompt`)
      expect(q.explanation.trim().length, q.id).toBeGreaterThan(15)
      expect(q.references.length, q.id).toBeGreaterThanOrEqual(1)
      expect(q.tags.length, q.id).toBeGreaterThanOrEqual(1)
      q.tags.forEach((tag, idx) => expectBilingualStrict(tag, `${q.id} tag ${idx}`))

      if (q.kind === 'single') {
        singleCount += 1
        expect(q.options, q.id).toHaveLength(4)
      } else {
        booleanCount += 1
        expect(q.options, q.id).toHaveLength(2)
      }

      const optionIds = new Set<string>()
      for (const opt of q.options) {
        expect(optionIds.has(opt.id), `${q.id} opt ${opt.id}`).toBe(false)
        optionIds.add(opt.id)
        expectBilingualStrict(opt.label, `${q.id} opt ${opt.id}`)
      }
      expect(optionIds.has(q.correctOptionId), `${q.id} correctOptionId`).toBe(true)

      if (q.anatomyLink) {
        linkedCount += 1
        if (q.anatomyLink.scenarioId) {
          expect(scenarioIds.has(q.anatomyLink.scenarioId), `${q.id} scenarioId`).toBe(true)
        }
        if (q.anatomyLink.approachId) {
          expect(approachIds.has(q.anatomyLink.approachId), `${q.id} approachId`).toBe(true)
        }
        if (q.anatomyLink.target) {
          expect(structureIds.has(q.anatomyLink.target.structureId), `${q.id} structureId`).toBe(true)
          if (q.anatomyLink.target.kind === 'part') {
            const part = subpartsById.get(q.anatomyLink.target.partId)
            expect(part, `${q.id} partId ${q.anatomyLink.target.partId}`).toBeDefined()
            expect(part!.parentId).toBe(q.anatomyLink.target.structureId)
          }
        }
      }
    }

    expect(singleCount).toBe(30)
    expect(booleanCount).toBe(10)
    expect(linkedCount).toBeGreaterThanOrEqual(32)
  })
})
