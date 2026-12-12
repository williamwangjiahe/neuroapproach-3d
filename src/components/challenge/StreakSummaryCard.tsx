import { Award, Compass, RotateCcw } from 'lucide-react'
import type { ChallengeAnatomyLink, ChallengeQuestion } from '../../types/challenge'
import { Term } from '../Term'

export function StreakSummaryCard({
  streak,
  bestEndlessStreak,
  newRecord,
  missedQuestion,
  pickedOptionId,
  lockedBySelfTest,
  onJumpTo3D,
  onRestart,
}: {
  streak: number
  bestEndlessStreak: number
  newRecord: boolean
  missedQuestion: ChallengeQuestion | null
  pickedOptionId: string | null
  lockedBySelfTest: boolean
  onJumpTo3D: (link: ChallengeAnatomyLink) => void
  onRestart: () => void
}) {
  const correctOption = missedQuestion?.options.find((opt) => opt.id === missedQuestion.correctOptionId)
  const pickedOption = missedQuestion?.options.find((opt) => opt.id === pickedOptionId)

  return (
    <section className="challenge-summary" aria-label="无尽连击结算">
      <div className="challenge-summary-hero">
        <div className="challenge-summary-score">
          <span>本轮连胜</span>
          <strong>{streak}</strong>
        </div>
        <div className="challenge-summary-meta">
          {newRecord && (
            <span className="challenge-record-badge">
              <Award size={13} />刷新最高纪录
            </span>
          )}
          <span>历史最高 {bestEndlessStreak} 题</span>
        </div>
      </div>

      {missedQuestion && (
        <div className="challenge-missed-box">
          <h4>止步错题复盘</h4>
          <p className="challenge-missed-prompt"><Term text={missedQuestion.prompt} /></p>
          {pickedOption && (
            <p className="challenge-missed-choice is-wrong">
              你的选择：<Term text={pickedOption.label} />
            </p>
          )}
          {correctOption && (
            <p className="challenge-missed-choice is-correct">
              正确答案：<Term text={correctOption.label} />
            </p>
          )}
          <p className="challenge-missed-exp">{missedQuestion.explanation}</p>
        </div>
      )}

      <div className="challenge-summary-actions">
        {missedQuestion?.anatomyLink && (
          <button
            type="button"
            className="chip challenge-jump-btn"
            disabled={lockedBySelfTest}
            title={lockedBySelfTest ? '请先提交当前自测考核后再联动 3D 视图' : '跳转到对应 3D 解剖结构或入路'}
            onClick={() => onJumpTo3D(missedQuestion.anatomyLink!)}
          >
            <Compass size={13} />
            <span>{lockedBySelfTest ? '自测锁定中' : '在 3D 视图定位复盘'}</span>
          </button>
        )}
        <button type="button" className="action-button guide-confirm" onClick={onRestart}>
          <RotateCcw size={14} /><span>再来一局</span>
        </button>
      </div>
    </section>
  )
}
