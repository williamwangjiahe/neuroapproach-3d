import { afterEach, describe, expect, it } from 'vitest'
import { CHALLENGE_QUESTIONS } from '../data/challengeQuestions'
import {
  CHALLENGE_STORAGE_KEY,
  computeCurrentCheckInStreak,
  createEmptyPersistedState,
  getDailyQuestionIndex,
  getLocalDateKey,
  getRecentSevenDays,
  pickNextEndlessQuestion,
  sanitizePersistedState,
  shiftDateKey,
} from '../engine/challengeEngine'
import { useChallengeStore } from '../store/useChallengeStore'

afterEach(() => {
  window.localStorage.removeItem(CHALLENGE_STORAGE_KEY)
  useChallengeStore.setState({
    ...createEmptyPersistedState(),
    activeTab: 'daily',
    endless: {
      status: 'idle',
      currentQuestionId: null,
      selectedOptionId: null,
      streak: 0,
      bestBeforeRun: 0,
      newRecord: false,
      seenIds: [],
      deckResets: 0,
      lastWrongQuestionId: null,
    },
  })
})

describe('challenge engine', () => {
  it('formats and shifts local calendar dates reliably', () => {
    expect(getLocalDateKey(new Date(2026, 2, 5, 9, 30))).toBe('2026-03-05')
    expect(shiftDateKey('2026-03-01', -1)).toBe('2026-02-28')
    expect(shiftDateKey('2024-02-29', 1)).toBe('2024-03-01')
  })

  it('selects deterministic non-repeating daily questions across an entire cycle', () => {
    const total = CHALLENGE_QUESTIONS.length
    expect(getDailyQuestionIndex('2026-12-12', total)).toBe(getDailyQuestionIndex('2026-12-12', total))

    const cycleIndices = new Set<number>()
    for (let day = 0; day < total; day += 1) {
      cycleIndices.add(getDailyQuestionIndex(shiftDateKey('2026-01-01', day), total))
    }
    expect(cycleIndices.size).toBe(total)
  })

  it('computes check-in streak and seven-day calendar dots accurately', () => {
    const records = {
      '2026-12-09': { dateKey: '2026-12-09', questionId: 'q1', selectedOptionId: 'a', isCorrect: true, answeredAt: 1 },
      '2026-12-10': { dateKey: '2026-12-10', questionId: 'q2', selectedOptionId: 'b', isCorrect: false, answeredAt: 2 },
      '2026-12-11': { dateKey: '2026-12-11', questionId: 'q3', selectedOptionId: 'a', isCorrect: true, answeredAt: 3 },
    }
    expect(computeCurrentCheckInStreak(records, '2026-12-12')).toBe(3)
    expect(computeCurrentCheckInStreak(records, '2026-12-13')).toBe(0)

    const week = getRecentSevenDays(records, '2026-12-12')
    expect(week).toHaveLength(7)
    expect(week.map((day) => day.status)).toEqual([
      'missed', 'missed', 'missed', 'correct', 'wrong', 'correct', 'pending',
    ])
  })

  it('draws progressive non-repeating endless questions and resets deck cleanly after exhaustion', () => {
    const first = pickNextEndlessQuestion(CHALLENGE_QUESTIONS, [], 0, () => 0)
    expect(first.deckReset).toBe(false)
    expect(first.question.difficulty).toBe(1)

    const allIds = CHALLENGE_QUESTIONS.map((q) => q.id)
    const reset = pickNextEndlessQuestion(CHALLENGE_QUESTIONS, allIds, 12, () => 0)
    expect(reset.deckReset).toBe(true)
    expect(allIds.slice(-3)).not.toContain(reset.question.id)
  })

  it('sanitizes corrupt or oversized persisted storage safely', () => {
    expect(sanitizePersistedState(null)).toEqual(createEmptyPersistedState())
    expect(sanitizePersistedState({ schemaVersion: 2 })).toEqual(createEmptyPersistedState())

    const oversizedRecords: Record<string, unknown> = {}
    for (let i = 0; i < 65; i += 1) {
      const key = shiftDateKey('2026-01-01', i)
      oversizedRecords[key] = {
        dateKey: key,
        questionId: 'lm-pterion-bones',
        selectedOptionId: 'a',
        isCorrect: true,
        answeredAt: 100 + i,
      }
    }
    oversizedRecords['bad-key'] = { questionId: 'x' }

    const sanitized = sanitizePersistedState({
      schemaVersion: 1,
      dailyRecords: oversizedRecords,
      bestDailyCheckInStreak: 5,
      bestEndlessStreak: -3,
      totalAnswered: 10,
      totalCorrect: 8,
      recentWrongIds: Array.from({ length: 25 }, (_, i) => `q-${i}`),
    })
    expect(Object.keys(sanitized.dailyRecords)).toHaveLength(60)
    expect(sanitized.dailyRecords['bad-key']).toBeUndefined()
    expect(sanitized.bestDailyCheckInStreak).toBe(5)
    expect(sanitized.bestEndlessStreak).toBe(0)
    expect(sanitized.recentWrongIds).toHaveLength(20)
  })

  it('persists daily attempt idempotently and tracks endless streaks and high score', () => {
    const store = useChallengeStore.getState()
    const dailyQ = CHALLENGE_QUESTIONS[0]
    store.submitDailyAnswer('2026-12-12', dailyQ, dailyQ.correctOptionId)
    store.submitDailyAnswer('2026-12-12', dailyQ, dailyQ.options.find((o) => o.id !== dailyQ.correctOptionId)!.id)
    expect(useChallengeStore.getState().totalAnswered).toBe(1)
    expect(useChallengeStore.getState().dailyRecords['2026-12-12'].isCorrect).toBe(true)

    useChallengeStore.getState().startEndlessRun(CHALLENGE_QUESTIONS, () => 0)
    const q1Id = useChallengeStore.getState().endless.currentQuestionId!
    const q1 = CHALLENGE_QUESTIONS.find((q) => q.id === q1Id)!
    useChallengeStore.getState().submitEndlessAnswer(q1, q1.correctOptionId)
    expect(useChallengeStore.getState().endless.status).toBe('answered-correct')
    expect(useChallengeStore.getState().endless.streak).toBe(1)
    expect(useChallengeStore.getState().bestEndlessStreak).toBe(1)
    expect(useChallengeStore.getState().endless.newRecord).toBe(true)

    useChallengeStore.getState().advanceEndlessQuestion(CHALLENGE_QUESTIONS, () => 0)
    const q2Id = useChallengeStore.getState().endless.currentQuestionId!
    const q2 = CHALLENGE_QUESTIONS.find((q) => q.id === q2Id)!
    const wrongOption = q2.options.find((o) => o.id !== q2.correctOptionId)!
    useChallengeStore.getState().submitEndlessAnswer(q2, wrongOption.id)
    expect(useChallengeStore.getState().endless.status).toBe('game-over')
    expect(useChallengeStore.getState().endless.streak).toBe(1)
    expect(useChallengeStore.getState().bestEndlessStreak).toBe(1)
    expect(useChallengeStore.getState().recentWrongIds[0]).toBe(q2.id)
  })
})
