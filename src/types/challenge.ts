import type { BilingualText, ReferenceCitation, ReviewStatus, SelectionTarget } from './neuro'

export type ChallengeQuestionKind = 'single' | 'boolean'

export type ChallengeDomain =
  | 'landmark'
  | 'approach'
  | 'relation'
  | 'vascular'
  | 'cranial_nerve'
  | 'pitfall'

export type ChallengeDifficulty = 1 | 2 | 3

export type ChallengeMode = 'daily' | 'endless'

export interface ChallengeOption {
  id: string
  /** 严格遵守 BilingualText 规范，严禁包含半角或全角括号 */
  label: BilingualText
}

export interface ChallengeAnatomyLink {
  scenarioId?: string
  approachId?: string
  target?: SelectionTarget
  revealLandmarks?: boolean
  revealSulcalKeypoints?: boolean
}

export interface ChallengeQuestion {
  id: string
  kind: ChallengeQuestionKind
  domain: ChallengeDomain
  difficulty: ChallengeDifficulty
  /** 题干双语字段，严禁包含半角或全角括号 */
  prompt: BilingualText
  options: ChallengeOption[]
  correctOptionId: string
  explanation: string
  /** 考点标签双语字段，严禁包含半角或全角括号 */
  tags: BilingualText[]
  anatomyLink?: ChallengeAnatomyLink
  references: ReferenceCitation[]
  reviewStatus: ReviewStatus
}

export interface DailyAttemptRecord {
  dateKey: string
  questionId: string
  selectedOptionId: string
  isCorrect: boolean
  answeredAt: number
}

export interface ChallengePersistedState {
  schemaVersion: 1
  dailyRecords: Record<string, DailyAttemptRecord>
  bestDailyCheckInStreak: number
  bestEndlessStreak: number
  totalAnswered: number
  totalCorrect: number
  recentWrongIds: string[]
}
