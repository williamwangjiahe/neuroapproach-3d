import { Sparkles } from 'lucide-react'
import { getLocalDateKey } from '../../engine/challengeEngine'
import { useChallengeStore } from '../../store/useChallengeStore'

export function RhotonChallengeTrigger({
  open,
  onOpen,
}: {
  open: boolean
  onOpen: () => void
}) {
  const dailyRecords = useChallengeStore((state) => state.dailyRecords)
  const pendingToday = !dailyRecords[getLocalDateKey()]

  return (
    <button
      type="button"
      className="brand-challenge-trigger"
      aria-label="Rhoton 每日一题与连击闯关"
      aria-haspopup="dialog"
      aria-expanded={open}
      title="Rhoton 每日一题 · 连击闯关 (Alt+R)"
      onClick={onOpen}
    >
      <Sparkles size={12} className="brand-challenge-icon" aria-hidden="true" />
      <span className="brand-challenge-label">Rhoton 解剖实验室</span>
      {pendingToday && <span className="challenge-pending-dot" aria-hidden="true" />}
    </button>
  )
}
