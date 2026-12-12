import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { PersistStorage } from 'zustand/middleware'
import {
  CHALLENGE_STORAGE_KEY,
  computeCurrentCheckInStreak,
  createEmptyPersistedState,
  pickNextEndlessQuestion,
  pruneDailyRecords,
  sanitizePersistedState,
} from '../engine/challengeEngine'
import type {
  ChallengeMode,
  ChallengePersistedState,
  ChallengeQuestion,
} from '../types/challenge'

export interface EndlessSessionState {
  status: 'idle' | 'playing' | 'answered-correct' | 'game-over'
  currentQuestionId: string | null
  selectedOptionId: string | null
  streak: number
  bestBeforeRun: number
  newRecord: boolean
  seenIds: string[]
  deckResets: number
  lastWrongQuestionId: string | null
}

const initialEndlessState: EndlessSessionState = {
  status: 'idle',
  currentQuestionId: null,
  selectedOptionId: null,
  streak: 0,
  bestBeforeRun: 0,
  newRecord: false,
  seenIds: [],
  deckResets: 0,
  lastWrongQuestionId: null,
}

export interface ChallengeStoreState extends ChallengePersistedState {
  activeTab: ChallengeMode
  endless: EndlessSessionState
  setActiveTab: (tab: ChallengeMode) => void
  submitDailyAnswer: (dateKey: string, question: ChallengeQuestion, optionId: string) => void
  startEndlessRun: (questions: readonly ChallengeQuestion[], rng?: () => number) => void
  submitEndlessAnswer: (question: ChallengeQuestion, optionId: string) => void
  advanceEndlessQuestion: (questions: readonly ChallengeQuestion[], rng?: () => number) => void
  resetEndlessToIdle: () => void
}

const challengeStorage: PersistStorage<ChallengePersistedState> = {
  getItem(name) {
    try {
      if (typeof window === 'undefined') return null
      const raw = window.localStorage.getItem(name)
      if (raw === null) return null
      const parsed = JSON.parse(raw) as { state?: unknown; version?: unknown } | null
      if (!parsed || parsed.version !== 1) return null
      return { state: sanitizePersistedState(parsed.state), version: 1 }
    } catch {
      return null
    }
  },
  setItem(name, value) {
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(name, JSON.stringify(value))
    } catch {
      // Restricted or full storage falls back gracefully to in-memory state.
    }
  },
  removeItem(name) {
    try {
      if (typeof window !== 'undefined') window.localStorage.removeItem(name)
    } catch {
      // Ignore storage access errors.
    }
  },
}

function prependWrongId(recentWrongIds: readonly string[], questionId: string): string[] {
  return [questionId, ...recentWrongIds.filter((id) => id !== questionId)].slice(0, 20)
}

export const useChallengeStore = create<ChallengeStoreState>()(persist(
  (set, get) => ({
    ...createEmptyPersistedState(),
    activeTab: 'daily',
    endless: initialEndlessState,

    setActiveTab: (activeTab) => set({ activeTab }),

    submitDailyAnswer: (dateKey, question, optionId) => {
      const state = get()
      if (state.dailyRecords[dateKey]) return
      if (!question.options.some((option) => option.id === optionId)) return

      const isCorrect = optionId === question.correctOptionId
      const nextRecords = pruneDailyRecords({
        ...state.dailyRecords,
        [dateKey]: {
          dateKey,
          questionId: question.id,
          selectedOptionId: optionId,
          isCorrect,
          answeredAt: Date.now(),
        },
      }, 60)
      const currentCheckIn = computeCurrentCheckInStreak(nextRecords, dateKey)
      set({
        dailyRecords: nextRecords,
        bestDailyCheckInStreak: Math.max(state.bestDailyCheckInStreak, currentCheckIn),
        totalAnswered: state.totalAnswered + 1,
        totalCorrect: state.totalCorrect + (isCorrect ? 1 : 0),
        recentWrongIds: isCorrect ? state.recentWrongIds : prependWrongId(state.recentWrongIds, question.id),
      })
    },

    startEndlessRun: (questions, rng = Math.random) => {
      if (questions.length === 0) return
      const { question } = pickNextEndlessQuestion(questions, [], 0, rng)
      const bestBeforeRun = get().bestEndlessStreak
      set({
        endless: {
          status: 'playing',
          currentQuestionId: question.id,
          selectedOptionId: null,
          streak: 0,
          bestBeforeRun,
          newRecord: false,
          seenIds: [question.id],
          deckResets: 0,
          lastWrongQuestionId: null,
        },
      })
    },

    submitEndlessAnswer: (question, optionId) => {
      const state = get()
      const { endless } = state
      if (endless.status !== 'playing' || endless.currentQuestionId !== question.id) return
      if (!question.options.some((option) => option.id === optionId)) return

      const isCorrect = optionId === question.correctOptionId
      if (isCorrect) {
        const nextStreak = endless.streak + 1
        set({
          bestEndlessStreak: Math.max(state.bestEndlessStreak, nextStreak),
          totalAnswered: state.totalAnswered + 1,
          totalCorrect: state.totalCorrect + 1,
          endless: {
            ...endless,
            status: 'answered-correct',
            selectedOptionId: optionId,
            streak: nextStreak,
            newRecord: nextStreak > endless.bestBeforeRun,
          },
        })
      } else {
        set({
          totalAnswered: state.totalAnswered + 1,
          recentWrongIds: prependWrongId(state.recentWrongIds, question.id),
          endless: {
            ...endless,
            status: 'game-over',
            selectedOptionId: optionId,
            lastWrongQuestionId: question.id,
          },
        })
      }
    },

    advanceEndlessQuestion: (questions, rng = Math.random) => {
      const { endless } = get()
      if (endless.status !== 'answered-correct' || questions.length === 0) return
      const { question, deckReset } = pickNextEndlessQuestion(questions, endless.seenIds, endless.streak, rng)
      set({
        endless: {
          ...endless,
          status: 'playing',
          currentQuestionId: question.id,
          selectedOptionId: null,
          seenIds: deckReset ? [question.id] : [...endless.seenIds, question.id],
          deckResets: endless.deckResets + (deckReset ? 1 : 0),
        },
      })
    },

    resetEndlessToIdle: () => set({ endless: initialEndlessState }),
  }),
  {
    name: CHALLENGE_STORAGE_KEY,
    version: 1,
    storage: challengeStorage,
    partialize: (state) => ({
      schemaVersion: state.schemaVersion,
      dailyRecords: state.dailyRecords,
      bestDailyCheckInStreak: state.bestDailyCheckInStreak,
      bestEndlessStreak: state.bestEndlessStreak,
      totalAnswered: state.totalAnswered,
      totalCorrect: state.totalCorrect,
      recentWrongIds: state.recentWrongIds,
    }),
  },
))
