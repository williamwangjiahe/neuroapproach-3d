import { APPROACH_CATEGORIES, SURGICAL_APPROACHES } from '../data/approaches'
import { LESION_SCENARIOS } from '../data/scenarios'
import type { ApproachCategoryMeta, ApproachRecommendation, LesionScenario, SurgicalApproach } from '../types/neuro'

export function normalizeApproachQuery(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[-‐‑–—_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface ScenarioApproachLink {
  scenario: LesionScenario
  recommendation: ApproachRecommendation
}

export interface ApproachSearchResult {
  approach: SurgicalApproach
  category: ApproachCategoryMeta | undefined
  score: number
  scenarios: ScenarioApproachLink[]
}

export interface CategorySearchResult {
  category: ApproachCategoryMeta
  score: number
  approaches: SurgicalApproach[]
  scenarios: ScenarioApproachLink[]
}

export interface UnifiedApproachSearch {
  categories: CategorySearchResult[]
  approaches: ApproachSearchResult[]
}

const scenariosByApproach = (() => {
  const map = new Map<string, ScenarioApproachLink[]>()
  for (const scenario of LESION_SCENARIOS) {
    for (const recommendation of scenario.recommendations) {
      const list = map.get(recommendation.approachId) ?? []
      list.push({ scenario, recommendation })
      map.set(recommendation.approachId, list)
    }
  }
  return map
})()

export function getScenariosForApproach(approachId: string): ScenarioApproachLink[] {
  return scenariosByApproach.get(approachId) ?? []
}

function scoreTerm(rawTerm: string, queryNorm: string, exactScore: number, partialScore: number): number {
  const term = normalizeApproachQuery(rawTerm)
  if (!term) return 0
  if (term === queryNorm) return exactScore
  if (term.startsWith(queryNorm)) return Math.max(partialScore, exactScore - 15)
  if (term.includes(queryNorm)) return partialScore
  if (queryNorm.length >= 2 && queryNorm.includes(term) && term.length >= 2) return Math.max(20, partialScore - 20)
  return 0
}

function scoreCategory(meta: ApproachCategoryMeta, queryNorm: string): number {
  return Math.max(
    scoreTerm(meta.name.zh, queryNorm, 95, 65),
    scoreTerm(meta.name.en, queryNorm, 95, 65),
    ...(meta.aliases ?? []).map((alias) => scoreTerm(alias, queryNorm, 85, 55)),
  )
}

function scoreApproach(approach: SurgicalApproach, category: ApproachCategoryMeta | undefined, queryNorm: string): number {
  return Math.max(
    scoreTerm(approach.name.zh, queryNorm, 120, 75),
    scoreTerm(approach.name.en, queryNorm, 120, 75),
    scoreTerm(approach.shortName.zh, queryNorm, 105, 70),
    scoreTerm(approach.shortName.en, queryNorm, 105, 70),
    ...(approach.aliases ?? []).map((alias) => scoreTerm(alias, queryNorm, 100, 68)),
    category ? Math.min(80, scoreCategory(category, queryNorm)) : 0,
  )
}

export function searchApproachesAndCategories(query: string): UnifiedApproachSearch {
  const queryNorm = normalizeApproachQuery(query)
  if (!queryNorm) return { categories: [], approaches: [] }

  const rankWeight = { primary: 0, alternative: 1, conditional: 2 } as const
  const categories: CategorySearchResult[] = []
  for (const meta of Object.values(APPROACH_CATEGORIES)) {
    const score = scoreCategory(meta, queryNorm)
    if (score <= 0) continue
    const matchingApproaches = SURGICAL_APPROACHES.filter((a) => a.category === meta.id)
    const scenarioBest = new Map<string, ScenarioApproachLink>()
    for (const item of matchingApproaches) {
      for (const link of getScenariosForApproach(item.id)) {
        const existing = scenarioBest.get(link.scenario.id)
        if (
          !existing
          || rankWeight[link.recommendation.rank] < rankWeight[existing.recommendation.rank]
          || (
            rankWeight[link.recommendation.rank] === rankWeight[existing.recommendation.rank]
            && link.recommendation.score > existing.recommendation.score
          )
        ) {
          scenarioBest.set(link.scenario.id, link)
        }
      }
    }
    categories.push({ category: meta, score, approaches: matchingApproaches, scenarios: [...scenarioBest.values()] })
  }
  categories.sort((a, b) => b.score - a.score)

  const approaches: ApproachSearchResult[] = []
  for (const approach of SURGICAL_APPROACHES) {
    const category = APPROACH_CATEGORIES[approach.category]
    const score = scoreApproach(approach, category, queryNorm)
    if (score <= 0) continue
    approaches.push({
      approach,
      category,
      score,
      scenarios: getScenariosForApproach(approach.id),
    })
  }
  approaches.sort((a, b) => b.score - a.score)

  return { categories, approaches }
}
