import { Check, Compass, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { CHALLENGE_DOMAIN_LABELS } from '../../data/challengeQuestions'
import type { ChallengeAnatomyLink, ChallengeQuestion } from '../../types/challenge'
import { Term } from '../Term'

const difficultyRoman: Record<ChallengeQuestion['difficulty'], string> = {
  1: 'I',
  2: 'II',
  3: 'III',
}

export function QuestionCard({
  question,
  selectedOptionId,
  lockedBySelfTest,
  onSelectOption,
  onJumpTo3D,
  footerAction,
}: {
  question: ChallengeQuestion
  selectedOptionId: string | null
  lockedBySelfTest: boolean
  onSelectOption: (optionId: string) => void
  onJumpTo3D: (link: ChallengeAnatomyLink) => void
  footerAction?: ReactNode
}) {
  const answered = selectedOptionId !== null
  const isCorrect = answered && selectedOptionId === question.correctOptionId

  return (
    <article className="challenge-question">
      <div className="challenge-q-meta">
        <span className="challenge-domain-chip">
          <Term text={CHALLENGE_DOMAIN_LABELS[question.domain]} />
        </span>
        <span className="challenge-badge-mono">
          {question.kind === 'boolean' ? '判断' : '单选'} · Lv.{difficultyRoman[question.difficulty]}
        </span>
      </div>

      <h3 className="challenge-prompt">
        <Term text={question.prompt} />
      </h3>

      <div className="challenge-options" role="group" aria-label="题目选项">
        {question.options.map((option, index) => {
          const isPicked = selectedOptionId === option.id
          const isAnswer = option.id === question.correctOptionId
          let stateClass = ''
          if (answered) {
            if (isAnswer) stateClass = ' is-correct'
            else if (isPicked) stateClass = ' is-wrong'
          }
          return (
            <button
              key={option.id}
              type="button"
              className={`challenge-option${stateClass}${isPicked ? ' is-selected' : ''}`}
              disabled={answered}
              aria-pressed={isPicked}
              onClick={() => onSelectOption(option.id)}
            >
              <kbd className="challenge-opt-key">{index + 1}</kbd>
              <span className="challenge-opt-text"><Term text={option.label} /></span>
              {answered && isAnswer && <Check size={14} className="challenge-opt-icon" aria-hidden="true" />}
              {answered && isPicked && !isAnswer && <X size={14} className="challenge-opt-icon" aria-hidden="true" />}
            </button>
          )
        })}
      </div>

      {answered && (
        <div className={`challenge-explanation${isCorrect ? ' is-correct' : ' is-wrong'}`} aria-live="polite">
          <div className="challenge-exp-head">
            <strong>{isCorrect ? '回答正确' : '回答有误'}</strong>
            <div className="challenge-tags">
              {question.tags.map((tag) => (
                <span key={tag.zh} className="challenge-tag"><Term text={tag} /></span>
              ))}
            </div>
          </div>
          <p>{question.explanation}</p>
          {question.references.length > 0 && (
            <p className="challenge-ref">
              参考：{question.references[0].title} · {question.references[0].chapterOrTopic}
            </p>
          )}
          <div className="challenge-exp-actions">
            {question.anatomyLink && (
              <button
                type="button"
                className="chip challenge-jump-btn"
                disabled={lockedBySelfTest}
                title={lockedBySelfTest ? '请先提交当前自测考核后再联动 3D 视图' : '跳转到对应 3D 解剖结构或入路'}
                onClick={() => onJumpTo3D(question.anatomyLink!)}
              >
                <Compass size={13} />
                <span>{lockedBySelfTest ? '自测锁定中' : '在 3D 视图定位复盘'}</span>
              </button>
            )}
            {footerAction}
          </div>
        </div>
      )}
    </article>
  )
}
