import { describe, expect, it } from 'vitest'
import { getScenariosForApproach, normalizeApproachQuery, searchApproachesAndCategories } from '../utils/approachSearch'

describe('approachSearch', () => {
  it('normalizes full-width characters, hyphens, and whitespace', () => {
    expect(normalizeApproachQuery('  Ｋａｗａｓｅ—入路  ')).toBe('kawase 入路')
    expect(normalizeApproachQuery('subtemporal / kawase')).toBe('subtemporal kawase')
  })

  it.each([
    ['Kawase 入路', ['subtemporal-kawase'], []],
    ['中颅底手术', ['subtemporal', 'modified-subtemporal', 'subtemporal-kawase'], ['middle-skull-base']],
    ['颞下入路', ['subtemporal', 'modified-subtemporal'], []],
    ['远外侧入路', ['far-lateral'], []],
    ['颞下岩前 Kawase 入路', ['subtemporal-kawase'], []],
  ])('matches classic query "%s" to the expected approaches and categories', (query, expectedApproachIds, expectedCategoryIds) => {
    const result = searchApproachesAndCategories(query)
    const hitApproachIds = result.approaches.map(({ approach }) => approach.id)
    for (const id of expectedApproachIds) {
      expect(hitApproachIds).toContain(id)
    }
    if (expectedCategoryIds.length > 0) {
      const hitCategoryIds = result.categories.map(({ category }) => category.id)
      for (const id of expectedCategoryIds) {
        expect(hitCategoryIds).toContain(id)
      }
    }
    const primaryHit = result.approaches.find(({ approach }) => approach.id === expectedApproachIds[0])!
    expect(primaryHit.scenarios.length).toBeGreaterThan(0)
  })

  it('links scenarios without duplicate entries per approach and ranks primary hits first in category search', () => {
    const kawaseScenarios = getScenariosForApproach('subtemporal-kawase')
    expect(kawaseScenarios.some(({ scenario }) => scenario.id === 'petroclival-tentorial')).toBe(true)
    expect(kawaseScenarios.some(({ scenario }) => scenario.id === 'insular-medial-temporal')).toBe(false)

    const middleBase = searchApproachesAndCategories('中颅底手术').categories.find(({ category }) => category.id === 'middle-skull-base')!
    const petroclivalLink = middleBase.scenarios.find(({ scenario }) => scenario.id === 'petroclival-tentorial')!
    expect(petroclivalLink.recommendation.approachId).toBe('subtemporal-kawase')
    expect(petroclivalLink.recommendation.rank).toBe('primary')
  })
})
