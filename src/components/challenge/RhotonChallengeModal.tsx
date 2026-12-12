import { ArrowRight, Flame, Trophy, X } from 'lucide-react'
import { useCallback, useEffect } from 'react'
import { CHALLENGE_QUESTIONS, challengeQuestionsById } from '../../data/challengeQuestions'
import { LESION_SCENARIOS } from '../../data/scenarios'
import {
  computeCurrentCheckInStreak,
  getDailyQuestion,
  getLocalDateKey,
  getRecentSevenDays,
} from '../../engine/challengeEngine'
import { useAppStore } from '../../store/useAppStore'
import { useChallengeStore } from '../../store/useChallengeStore'
import type { ChallengeAnatomyLink, ChallengeMode } from '../../types/challenge'
import { Term } from '../Term'
import { QuestionCard } from './QuestionCard'
import { StreakSummaryCard } from './StreakSummaryCard'

export default function RhotonChallengeModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const {
    activeTab,
    dailyRecords,
    bestEndlessStreak,
    totalAnswered,
    totalCorrect,
    endless,
    setActiveTab,
    submitDailyAnswer,
    startEndlessRun,
    submitEndlessAnswer,
    advanceEndlessQuestion,
  } = useChallengeStore()
  const appMode = useAppStore((state) => state.mode)
  const selfTestSubmitted = useAppStore((state) => state.selfTest.submitted)
  const lockedBySelfTest = appMode === 'selftest' && !selfTestSubmitted

  const todayKey = getLocalDateKey()
  const dailyQuestion = getDailyQuestion(CHALLENGE_QUESTIONS, todayKey)
  const todayRecord = dailyRecords[todayKey]
  const currentCheckInStreak = computeCurrentCheckInStreak(dailyRecords, todayKey)
  const sevenDays = getRecentSevenDays(dailyRecords, todayKey)

  const currentEndlessQuestion = endless.currentQuestionId
    ? challengeQuestionsById.get(endless.currentQuestionId) ?? null
    : null
  const missedQuestion = endless.lastWrongQuestionId
    ? challengeQuestionsById.get(endless.lastWrongQuestionId) ?? null
    : null

  const switchTab = useCallback((nextTab: ChallengeMode) => {
    setActiveTab(nextTab)
    if (nextTab === 'endless' && useChallengeStore.getState().endless.status === 'idle') {
      startEndlessRun(CHALLENGE_QUESTIONS)
    }
  }, [setActiveTab, startEndlessRun])

  const enterEndlessFromDaily = useCallback(() => {
    setActiveTab('endless')
    const currentStatus = useChallengeStore.getState().endless.status
    if (currentStatus === 'idle' || currentStatus === 'game-over') {
      startEndlessRun(CHALLENGE_QUESTIONS)
    }
  }, [setActiveTab, startEndlessRun])

  const handleJumpTo3D = useCallback((link: ChallengeAnatomyLink) => {
    const appState = useAppStore.getState()
    if (appState.mode === 'selftest' && !appState.selfTest.submitted) return

    let resolvedScenarioId = link.scenarioId
    if (!resolvedScenarioId && link.approachId) {
      const currentScenario = LESION_SCENARIOS.find((item) => item.id === appState.selectedScenarioId)
      const currentSupports = currentScenario?.recommendations.some((rec) => rec.approachId === link.approachId)
      if (!currentSupports) {
        resolvedScenarioId = LESION_SCENARIOS.find((item) =>
          item.recommendations.some((rec) => rec.approachId === link.approachId),
        )?.id
      }
    }

    if (appState.mode === 'free' && (resolvedScenarioId || link.approachId)) {
      appState.setMode('study')
    }
    if (resolvedScenarioId) appState.selectScenario(resolvedScenarioId)
    if (link.approachId) appState.selectApproach(link.approachId)
    if (link.target) {
      appState.setFocusedTarget(link.target)
      if (useAppStore.getState().isolationLevel === 0) appState.setIsolationLevel(0.55)
    }
    if (link.revealLandmarks) appState.setShowLandmarks(true)
    if (link.revealSulcalKeypoints) appState.setShowSulcalKeypoints(true)
    onClose()
  }, [onClose])

  useEffect(() => {
    if (open && activeTab === 'endless' && endless.status === 'idle') {
      startEndlessRun(CHALLENGE_QUESTIONS)
    }
  }, [activeTab, endless.status, open, startEndlessRun])

  useEffect(() => {
    if (!open) return
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
        return
      }
      const target = event.target
      if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) {
        return
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return

      const numeric = Number(event.key)
      if (Number.isInteger(numeric) && numeric >= 1 && numeric <= 4) {
        if (activeTab === 'daily' && !todayRecord) {
          const picked = dailyQuestion.options[numeric - 1]
          if (picked) {
            event.preventDefault()
            submitDailyAnswer(todayKey, dailyQuestion, picked.id)
          }
        } else if (activeTab === 'endless' && endless.status === 'playing' && currentEndlessQuestion) {
          const picked = currentEndlessQuestion.options[numeric - 1]
          if (picked) {
            event.preventDefault()
            submitEndlessAnswer(currentEndlessQuestion, picked.id)
          }
        }
        return
      }

      if (event.key === 'Enter') {
        if (activeTab === 'daily' && todayRecord) {
          event.preventDefault()
          enterEndlessFromDaily()
        } else if (activeTab === 'endless' && endless.status === 'answered-correct') {
          event.preventDefault()
          advanceEndlessQuestion(CHALLENGE_QUESTIONS)
        } else if (activeTab === 'endless' && endless.status === 'game-over') {
          event.preventDefault()
          startEndlessRun(CHALLENGE_QUESTIONS)
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [
    activeTab,
    advanceEndlessQuestion,
    currentEndlessQuestion,
    dailyQuestion,
    endless.status,
    enterEndlessFromDaily,
    onClose,
    open,
    startEndlessRun,
    submitDailyAnswer,
    submitEndlessAnswer,
    todayKey,
    todayRecord,
  ])

  if (!open) return null

  const accuracyPct = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0

  return (
    <div className="guide-backdrop" onClick={onClose}>
      <section
        className="guide-modal challenge-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rhoton-challenge-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="guide-head">
          <div className="guide-head-copy">
            <h2 id="rhoton-challenge-title">
              <Term text={{ zh: 'Rhoton 每日一题', en: 'Rhoton daily challenge' }} />
            </h2>
            <p className="muted">
              神经解剖标志 · 手术入路权衡 · 术中避险快问快答
            </p>
          </div>
          <button type="button" className="icon-button" aria-label="关闭每日一题" onClick={onClose}>
            <X size={16} />
          </button>
        </header>

        <div className="challenge-stats-bar">
          <div className="challenge-stats-chips">
            <span className="challenge-stat-chip">
              <Flame size={13} />连续打卡 <b>{currentCheckInStreak}</b> 天
            </span>
            <span className="challenge-stat-chip">
              <Trophy size={13} />最高连胜 <b>{bestEndlessStreak}</b> 题
            </span>
            {totalAnswered > 0 && (
              <span className="challenge-stat-chip muted">
                累计 {totalCorrect}/{totalAnswered} · {accuracyPct}%
              </span>
            )}
          </div>
          <div className="challenge-week-dots" aria-label="近 7 日打卡记录">
            {sevenDays.map((day) => (
              <span
                key={day.dateKey}
                className={`challenge-day-dot is-${day.status}`}
                title={`${day.dateKey}`}
              >
                {day.dayLabel}
              </span>
            ))}
          </div>
        </div>

        <nav className="clinical-tabs challenge-tabs" role="tablist" aria-label="挑战模式切换">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'daily'}
            onClick={() => switchTab('daily')}
          >
            每日一题
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'endless'}
            onClick={() => switchTab('endless')}
          >
            无尽连击
          </button>
        </nav>

        <div className="guide-scroll challenge-scroll">
          {activeTab === 'daily' && (
            <>
              <div className="challenge-subhead">
                <span className="muted">今日期号 {todayKey}</span>
                <span className="challenge-status-pill">
                  {todayRecord ? (todayRecord.isCorrect ? '今日已打卡 · 正确' : '今日已打卡 · 错题复盘') : '今日待作答'}
                </span>
              </div>
              <QuestionCard
                question={dailyQuestion}
                selectedOptionId={todayRecord?.selectedOptionId ?? null}
                lockedBySelfTest={lockedBySelfTest}
                onSelectOption={(optionId) => submitDailyAnswer(todayKey, dailyQuestion, optionId)}
                onJumpTo3D={handleJumpTo3D}
                footerAction={(
                  <button
                    type="button"
                    className="action-button guide-confirm"
                    onClick={enterEndlessFromDaily}
                  >
                    <span>进入无尽连击闯关</span>
                    <ArrowRight size={14} />
                  </button>
                )}
              />
            </>
          )}

          {activeTab === 'endless' && (
            <>
              {endless.status === 'game-over' ? (
                <StreakSummaryCard
                  streak={endless.streak}
                  bestEndlessStreak={bestEndlessStreak}
                  newRecord={endless.newRecord}
                  missedQuestion={missedQuestion}
                  pickedOptionId={endless.selectedOptionId}
                  lockedBySelfTest={lockedBySelfTest}
                  onJumpTo3D={handleJumpTo3D}
                  onRestart={() => startEndlessRun(CHALLENGE_QUESTIONS)}
                />
              ) : currentEndlessQuestion && (
                <>
                  <div className="challenge-subhead">
                    <span className="challenge-live-streak">
                      当前连胜 <b>{endless.streak}</b> 题
                    </span>
                    <span className="muted">历史最高 {bestEndlessStreak} 题 · 错一题即结算</span>
                  </div>
                  <QuestionCard
                    question={currentEndlessQuestion}
                    selectedOptionId={endless.selectedOptionId}
                    lockedBySelfTest={lockedBySelfTest}
                    onSelectOption={(optionId) => submitEndlessAnswer(currentEndlessQuestion, optionId)}
                    onJumpTo3D={handleJumpTo3D}
                    footerAction={endless.status === 'answered-correct' ? (
                      <button
                        type="button"
                        className="action-button guide-confirm"
                        onClick={() => advanceEndlessQuestion(CHALLENGE_QUESTIONS)}
                      >
                        <span>下一题</span>
                        <ArrowRight size={14} />
                      </button>
                    ) : undefined}
                  />
                </>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  )
}
