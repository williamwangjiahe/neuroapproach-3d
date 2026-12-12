import type { ChallengeDomain, ChallengeQuestion } from '../types/challenge'
import type { BilingualText } from '../types/neuro'
import { APPROACH_QUESTIONS } from './challenge/approaches'
import { LANDMARK_QUESTIONS } from './challenge/landmarks'
import { NEUROVASCULAR_QUESTIONS } from './challenge/neurovascular'
import { SKULL_BASE_DURA_QUESTIONS } from './challenge/skullBaseDura'

export const CHALLENGE_DOMAIN_LABELS: Record<ChallengeDomain, BilingualText> = {
  landmark: { zh: '颅骨与沟回标志', en: 'Craniometric and sulcal landmarks' },
  approach: { zh: '入路与开颅要点', en: 'Surgical approaches and craniotomy' },
  relation: { zh: '颅底与硬膜毗邻', en: 'Skull base and dural relations' },
  vascular: { zh: '血管分段与穿支', en: 'Vascular segments and perforators' },
  cranial_nerve: { zh: '脑神经与微血管减压', en: 'Cranial nerves and MVD' },
  pitfall: { zh: '体位与术中避险', en: 'Positioning and surgical pitfalls' },
}

export const CHALLENGE_QUESTIONS: ChallengeQuestion[] = [
  ...LANDMARK_QUESTIONS,
  ...APPROACH_QUESTIONS,
  ...NEUROVASCULAR_QUESTIONS,
  ...SKULL_BASE_DURA_QUESTIONS,
]

export const challengeQuestionsById: ReadonlyMap<string, ChallengeQuestion> = new Map(
  CHALLENGE_QUESTIONS.map((question) => [question.id, question]),
)
