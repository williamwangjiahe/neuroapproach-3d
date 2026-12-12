import type {
  ChallengePersistedState, ChallengeQuestion, DailyAttemptRecord,
} from '../types/challenge'

export const CHALLENGE_STORAGE_KEY = 'neuroapproach-rhoton-challenge-v1'
const MS_PER_DAY = 86_400_000
const ANCHOR_UTC_MS = Date.UTC(2026, 0, 1)
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export function createEmptyPersistedState(): ChallengePersistedState {
  return {
    schemaVersion: 1,
    dailyRecords: {},
    bestDailyCheckInStreak: 0,
    bestEndlessStreak: 0,
    totalAnswered: 0,
    totalCorrect: 0,
    recentWrongIds: [],
  }
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseDateParts(dateKey: string): [number, number, number] {
  if (!DATE_KEY_PATTERN.test(dateKey)) {
    const fallback = getLocalDateKey()
    const [y, m, d] = fallback.split('-').map(Number)
    return [y, m, d]
  }
  const [y, m, d] = dateKey.split('-').map(Number)
  return [y, m, d]
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = parseDateParts(dateKey)
  const shifted = new Date(y, m - 1, d + deltaDays)
  return getLocalDateKey(shifted)
}

export function fnv1a32(input: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function getDailyQuestionIndex(dateKey: string, totalCount: number): number {
  if (totalCount <= 0) return 0
  const [y, m, d] = parseDateParts(dateKey)
  const dayOffset = Math.round((Date.UTC(y, m - 1, d) - ANCHOR_UTC_MS) / MS_PER_DAY)
  const cycle = Math.floor(dayOffset / totalCount)
  const slot = ((dayOffset % totalCount) + totalCount) % totalCount
  const perm = Array.from({ length: totalCount }, (_, index) => index)
  const nextRand = mulberry32(fnv1a32(`rhoton-cycle:${cycle}:${totalCount}`))
  for (let i = totalCount - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1))
    const tmp = perm[i]
    perm[i] = perm[j]
    perm[j] = tmp
  }
  return perm[slot]
}

export function getDailyQuestion(
  questions: readonly ChallengeQuestion[],
  dateKey: string,
): ChallengeQuestion {
  const index = getDailyQuestionIndex(dateKey, questions.length)
  return questions[index]
}

export function computeCurrentCheckInStreak(
  dailyRecords: Record<string, DailyAttemptRecord>,
  todayKey: string,
): number {
  let cursor = dailyRecords[todayKey] ? todayKey : shiftDateKey(todayKey, -1)
  let streak = 0
  while (dailyRecords[cursor]) {
    streak += 1
    cursor = shiftDateKey(cursor, -1)
  }
  return streak
}

export interface SevenDayStatus {
  dateKey: string
  dayLabel: string
  status: 'correct' | 'wrong' | 'missed' | 'pending'
}

export function getRecentSevenDays(
  dailyRecords: Record<string, DailyAttemptRecord>,
  todayKey: string,
): SevenDayStatus[] {
  const result: SevenDayStatus[] = []
  for (let offset = -6; offset <= 0; offset += 1) {
    const dateKey = shiftDateKey(todayKey, offset)
    const record = dailyRecords[dateKey]
    const dayLabel = offset === 0 ? '今' : String(Number(dateKey.slice(8, 10)))
    let status: SevenDayStatus['status']
    if (record) status = record.isCorrect ? 'correct' : 'wrong'
    else status = offset === 0 ? 'pending' : 'missed'
    result.push({ dateKey, dayLabel, status })
  }
  return result
}

export function pruneDailyRecords(
  records: Record<string, DailyAttemptRecord>,
  maxDays = 60,
): Record<string, DailyAttemptRecord> {
  const keys = Object.keys(records).sort()
  if (keys.length <= maxDays) return { ...records }
  const keepKeys = keys.slice(keys.length - maxDays)
  const next: Record<string, DailyAttemptRecord> = {}
  for (const key of keepKeys) next[key] = records[key]
  return next
}

export function pickNextEndlessQuestion(
  questions: readonly ChallengeQuestion[],
  seenIds: readonly string[],
  currentStreak: number,
  rng: () => number = Math.random,
): { question: ChallengeQuestion; deckReset: boolean } {
  const seenSet = new Set(seenIds)
  let pool = questions.filter((question) => !seenSet.has(question.id))
  let deckReset = false

  if (pool.length === 0) {
    deckReset = true
    const recentTail = questions.length > 3 ? new Set(seenIds.slice(-3)) : new Set<string>()
    pool = questions.filter((question) => !recentTail.has(question.id))
    if (pool.length === 0) pool = [...questions]
  }

  let candidates: ChallengeQuestion[] = pool
  if (currentStreak < 3) {
    const easy = pool.filter((q) => q.difficulty === 1)
    const medium = pool.filter((q) => q.difficulty <= 2)
    candidates = easy.length > 0 ? easy : medium.length > 0 ? medium : pool
  } else if (currentStreak < 8) {
    const mid = currentStreak < 5
      ? pool.filter((q) => q.difficulty <= 2)
      : pool.filter((q) => q.difficulty >= 2)
    if (mid.length > 0) candidates = mid
  }

  const rawIndex = Math.floor(rng() * candidates.length)
  const index = Math.min(candidates.length - 1, Math.max(0, rawIndex))
  return { question: candidates[index], deckReset }
}

function toNonNegativeInt(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value) : fallback
}

export function sanitizePersistedState(raw: unknown): ChallengePersistedState {
  if (!raw || typeof raw !== 'object') return createEmptyPersistedState()
  const record = raw as Record<string, unknown>
  if (record.schemaVersion !== 1) return createEmptyPersistedState()

  const validRecords: Record<string, DailyAttemptRecord> = {}
  if (record.dailyRecords && typeof record.dailyRecords === 'object') {
    for (const [key, entry] of Object.entries(record.dailyRecords as Record<string, unknown>)) {
      if (!DATE_KEY_PATTERN.test(key) || !entry || typeof entry !== 'object') continue
      const item = entry as Record<string, unknown>
      if (
        typeof item.questionId === 'string' && item.questionId.length > 0
        && typeof item.selectedOptionId === 'string' && item.selectedOptionId.length > 0
        && typeof item.isCorrect === 'boolean'
        && typeof item.answeredAt === 'number' && Number.isFinite(item.answeredAt)
      ) {
        validRecords[key] = {
          dateKey: key,
          questionId: item.questionId,
          selectedOptionId: item.selectedOptionId,
          isCorrect: item.isCorrect,
          answeredAt: item.answeredAt,
        }
      }
    }
  }

  const prunedRecords = pruneDailyRecords(validRecords, 60)
  const wrongIds = Array.isArray(record.recentWrongIds)
    ? [...new Set(record.recentWrongIds.filter((id): id is string => typeof id === 'string' && id.length > 0))].slice(0, 20)
    : []

  return {
    schemaVersion: 1,
    dailyRecords: prunedRecords,
    bestDailyCheckInStreak: toNonNegativeInt(record.bestDailyCheckInStreak),
    bestEndlessStreak: toNonNegativeInt(record.bestEndlessStreak),
    totalAnswered: toNonNegativeInt(record.totalAnswered),
    totalCorrect: toNonNegativeInt(record.totalCorrect),
    recentWrongIds: wrongIds,
  }
}
