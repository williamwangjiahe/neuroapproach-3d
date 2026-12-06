import { LESION_SCENARIOS } from '../data/scenarios'
import { SURGICAL_APPROACHES } from '../data/approaches'
import { ANATOMY_CATALOG } from '../data/anatomyCatalog'
import { useAppStore } from '../store/useAppStore'
import type { LesionScenario } from '../types/neuro'
import { approachesById, structuresById } from './labData'
import { Term } from './Term'

export function SelfTestOverlay({ scenario, onReveal }: { scenario: LesionScenario; onReveal: (id: string) => void }) {
  const {
    selfTest, pickSelfTestApproach, toggleSelfTestRisk, submitSelfTest, selectScenario, setActiveRightTab,
  } = useAppStore()
  const number = LESION_SCENARIOS.indexOf(scenario)
  const primary = scenario.recommendations.find((item) => item.rank === 'primary') ?? scenario.recommendations[0]
  const targetStep = primary.corridorSteps[primary.corridorSteps.length - 1]
  const riskIds = new Set(targetStep.structuresAtRisk)
  const approachIds = new Set(scenario.recommendations.map((item) => item.approachId))
  for (let index = 0; approachIds.size < 4; index++) {
    approachIds.add(SURGICAL_APPROACHES[(number * 3 + index) % SURGICAL_APPROACHES.length].id)
  }
  const riskOptions = new Set(riskIds)
  for (const step of [...primary.corridorSteps].reverse()) {
    for (const id of step.visibleStructures) if (riskOptions.size < 8) riskOptions.add(id)
  }
  for (let index = 0; riskOptions.size < 8; index++) {
    riskOptions.add(ANATOMY_CATALOG[(number * 5 + index * 3) % ANATOMY_CATALOG.length].id)
  }
  const correctApproach = selfTest.pickedApproachId === primary.approachId
  const correctRisks = selfTest.pickedRiskIds.length === riskIds.size && selfTest.pickedRiskIds.every((id) => riskIds.has(id))

  if (selfTest.submitted) {
    return (
      <section className="quiz-result" aria-label="考核结果">
        <h2 role="status">{correctApproach && correctRisks ? '本题正确' : '本题未全部答对'}</h2>
        <p>首选入路 · <Term text={approachesById.get(primary.approachId)!.name} /></p>
        <p>{primary.rationale}</p>
        <p className="muted">靶区风险 · {correctRisks ? '选择正确' : '答案如下'}</p>
        <ul className="clinical-bullets">{[...riskIds].map((id) =>
          <li key={id}><Term text={structuresById.get(id)!.name} /></li>)}</ul>
        <p>{targetStep.description}</p>
        <ul className="clinical-bullets">{targetStep.pitfalls.map((item) => <li key={item}>{item}</li>)}</ul>
        <button className="action-button" onClick={() =>
          selectScenario(LESION_SCENARIOS[(number + 1) % LESION_SCENARIOS.length].id)}>下一病例</button>
      </section>
    )
  }

  return (
    <form className="self-test" onSubmit={(event) => {
      event.preventDefault()
      submitSelfTest(correctApproach && correctRisks)
      onReveal(primary.approachId)
      setActiveRightTab('comparison')
    }}>
      <h3>病例 {String(number + 1).padStart(2, '0')}</h3>
      <p>{scenario.clinicalVignette}</p>
      <p className="muted">{scenario.imagingSummary}</p>
      <fieldset>
        <legend>选择首选入路</legend>
        {SURGICAL_APPROACHES.filter((item) => approachIds.has(item.id)).map((item) => (
          <label className="quiz-option" key={item.id}>
            <input type="radio" name="quiz-approach" checked={selfTest.pickedApproachId === item.id}
              onChange={() => pickSelfTestApproach(item.id)} />
            <Term text={item.name} />
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>选择首选入路靶区的风险结构（多选）</legend>
        {ANATOMY_CATALOG.filter((item) => riskOptions.has(item.id)).map((item) => (
          <label className="quiz-option" key={item.id}>
            <input type="checkbox" checked={selfTest.pickedRiskIds.includes(item.id)} onChange={() => toggleSelfTestRisk(item.id)} />
            <Term text={item.name} />
          </label>
        ))}
      </fieldset>
      <button className="action-button" type="submit" disabled={!selfTest.pickedApproachId || !selfTest.pickedRiskIds.length}>
        提交答案
      </button>
    </form>
  )
}
