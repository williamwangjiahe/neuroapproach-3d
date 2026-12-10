import { BadgeCheck, ChevronRight, Crosshair, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CRANIOMETRIC_LANDMARKS } from '../data/anatomyCatalog'
import { APPROACH_CATEGORIES } from '../data/approaches'
import { subpartsByParentId } from '../data/neurovascularSubparts'
import { RIBAS_SULCAL_KEYPOINTS } from '../data/sulcalKeypoints'
import { compareApproachCoverage, evaluateApproachCoverage } from '../engine/reachEvaluator'
import { selectIncisionVariantId, useAppStore } from '../store/useAppStore'
import type {
  ApproachRecommendation, BilingualText, CorridorStep, CoverageEvaluation, CustomLesion, LesionScenario, PoseAdjust,
  ReferenceCitation, SelectionTarget, SpatialEvaluationResult, SurgicalApproach, SurgicalReachEnvelope,
} from '../types/neuro'
import { useAtlasLoadState } from './viewport/atlasLoader'
import { approachesById, getIncisionVariant, mirrorStructureId, structuresById } from './labData'
import { reflectRas } from './labData'
import { SelfTestOverlay } from './SelfTestOverlay'
import { Term } from './Term'
import { MVD_PROFILES } from './viewport/mvdDeformation'

const tabs = [
  { id: 'comparison', label: '入路对比' },
  { id: 'craniotomy', label: '体位·切口·开颅' },
  { id: 'corridor', label: '术野解剖' },
] as const

const rankLabels: Record<ApproachRecommendation['rank'], string> = {
  primary: '首选', alternative: '备选', conditional: '条件性',
}
const rankOrder = { primary: 0, alternative: 1, conditional: 2 }

function Bullets({ items }: { items: string[] }) {
  if (!items.length) return null
  return <ul className="clinical-bullets">{items.map((item) => <li key={item}>{item}</li>)}</ul>
}

const coverageVerdicts: Record<CoverageEvaluation['status'], BilingualText> = {
  full: { zh: '核心完全覆盖', en: 'Full core coverage' },
  extended: { zh: '扩展可达', en: 'Within extended reach' },
  partial: { zh: '部分覆盖', en: 'Partial coverage' },
  uncovered: { zh: '超出范围', en: 'Outside reach' },
}

const boundaryLabels: [keyof SurgicalReachEnvelope['anatomicalLimits'], BilingualText][] = [
  ['superior', { zh: '上界', en: 'Superior' }],
  ['inferior', { zh: '下界', en: 'Inferior' }],
  ['medial', { zh: '内界', en: 'Medial' }],
  ['lateral', { zh: '外界', en: 'Lateral' }],
]

function CoverageBadge({ status }: Pick<CoverageEvaluation, 'status'>) {
  return <span className="coverage-badge" data-status={status}><Term text={coverageVerdicts[status]} /></span>
}

function CoverageTable({ columns }: { columns: { approach: SurgicalApproach; result: CoverageEvaluation }[] }) {
  return (
    <table className="coverage-table" aria-label="入路范围对比">
      <thead>
        <tr>
          <th scope="col"><Term text={{ zh: '指标', en: 'Metric' }} /></th>
          {columns.map(({ approach }, index) => (
            <th scope="col" key={approach.id} className="coverage-approach">
              <span>{index === 0 ? '入路 A' : '入路 B'}</span>
              <Term text={approach.shortName} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row"><Term text={{ zh: '核心覆盖', en: 'Core coverage' }} /></th>
          {columns.map(({ result }) => <td key={result.approachId} className="coverage-percent">{result.coreCoveragePct}%</td>)}
        </tr>
        <tr>
          <th scope="row"><Term text={{ zh: '总覆盖', en: 'Total coverage' }} /></th>
          {columns.map(({ result }) => <td key={result.approachId} className="coverage-percent">{result.totalCoveragePct}%</td>)}
        </tr>
        <tr>
          <th scope="row"><Term text={{ zh: '判定状态', en: 'Verdict' }} /></th>
          {columns.map(({ result }) => <td key={result.approachId}><CoverageBadge status={result.status} /></td>)}
        </tr>
        <tr>
          <th scope="row"><Term text={{ zh: '未覆盖方向', en: 'Uncovered directions' }} /></th>
          {columns.map(({ result }) => <td key={result.approachId}>{result.uncoveredDirections.join('、') || '—'}</td>)}
        </tr>
        <tr>
          <th scope="row"><Term text={{ zh: '盲区', en: 'Blind spots' }} /></th>
          {columns.map(({ approach }) => <td key={approach.id}>{approach.reachEnvelope.blindSpots.join('、') || '—'}</td>)}
        </tr>
      </tbody>
    </table>
  )
}

function CoveragePanel({ approach, compareApproach, lesion, reflected }: {
  approach: SurgicalApproach
  compareApproach: SurgicalApproach | null
  lesion: CustomLesion
  reflected: boolean
}) {
  const { showBilingual, setCompareApproachId } = useAppStore()
  const [active, comparison] = useMemo(() => {
    if (!compareApproach) return [evaluateApproachCoverage(approach, lesion, reflected)]
    const results = compareApproachCoverage([approach, compareApproach], lesion, reflected)
    // A stays the active approach regardless of the coverage ranking.
    return results[0].approachId === approach.id ? results : results.reverse()
  }, [approach, compareApproach, lesion, reflected])
  const { anatomicalLimits, typicalTargets, blindSpots } = approach.reachEnvelope

  return (
    <section className="coverage-panel">
      <h3><Term text={{ zh: '手术范围与覆盖判定', en: 'Surgical reach and coverage' }} /></h3>
      <div className="coverage-result">
        <CoverageBadge status={active.status} />
        <span className="coverage-percent">核心覆盖 {active.coreCoveragePct}% · 总覆盖 {active.totalCoveragePct}%</span>
      </div>
      <p className="muted">{active.summary}</p>
      {active.uncoveredDirections.length > 0 && (
        <p className="coverage-misses"><Term text={{ zh: '未覆盖方向', en: 'Uncovered directions' }} />{' '}{active.uncoveredDirections.join('、')}</p>
      )}
      <details className="clinical-details">
        <summary><Term text={{ zh: '解剖边界与盲区', en: 'Anatomical boundaries and blind spots' }} /></summary>
        <dl className="coverage-boundaries">
          {boundaryLabels.map(([id, label]) => (
            <div key={id}><dt><Term text={label} /></dt><dd>{anatomicalLimits[id]}</dd></div>
          ))}
        </dl>
        <h4><Term text={{ zh: '典型靶点', en: 'Typical targets' }} /></h4><Bullets items={typicalTargets} />
        <h4><Term text={{ zh: '盲区', en: 'Blind spots' }} /></h4><Bullets items={blindSpots} />
      </details>
      <label className="coverage-select">
        <Term text={{ zh: '叠加对比入路范围', en: 'Overlay a comparison approach' }} />
        <select value={compareApproach?.id ?? ''} onChange={(event) => setCompareApproachId(event.target.value || null)}>
          <option value="">{showBilingual ? '关闭对比 · Compare off' : '关闭对比'}</option>
          {[...approachesById.values()].filter(({ id }) => id !== approach.id).map(({ id, name }) => (
            <option value={id} key={id}>{showBilingual ? name.zh + ' · ' + name.en : name.zh}</option>
          ))}
        </select>
      </label>
      {compareApproach && comparison && <CoverageTable columns={[
        { approach, result: active },
        { approach: compareApproach, result: comparison },
      ]} />}
    </section>
  )
}

function Comparison({ scenario, evaluation, approach, compareApproach, lesion, reflected, onSelect }: {
  scenario: LesionScenario
  evaluation: SpatialEvaluationResult | null
  approach: SurgicalApproach
  compareApproach: SurgicalApproach | null
  lesion: CustomLesion
  reflected: boolean
  onSelect: (id: string) => void
}) {
  const { mvdSubtype, setMvdSubtype, focusCameraOn } = useAppStore()
  const mvdProfile = MVD_PROFILES[mvdSubtype]
  const recommendations = evaluation?.recommendations ?? [...scenario.recommendations]
    .sort((a, b) => rankOrder[a.rank] - rankOrder[b.rank] || b.score - a.score)
  const activeRec = !evaluation ? scenario.recommendations.find((rec) => rec.approachId === approach.id) : undefined
  return (
    <>
      <section className="clinical-intro">
        <h2><Term text={evaluation?.region ?? scenario.name} /></h2>
        <p>{evaluation?.interpretation ?? scenario.imagingSummary}</p>
        {!evaluation && scenario.id === 'mvd-tn-hfs' && (
          <div className="mvd-control-box">
            <div className="subtype-switch" role="group" aria-label="微血管减压靶点亚型">
              <button type="button" className="chip" aria-pressed={mvdSubtype === 'tn'}
                onClick={() => setMvdSubtype('tn')}>三叉神经 V 根</button>
              <button type="button" className="chip" aria-pressed={mvdSubtype === 'hfs'}
                onClick={() => setMvdSubtype('hfs')}>面神经 VII 根</button>
              <button type="button" className="chip"
                onClick={() => focusCameraOn(reflectRas(mvdProfile.rezRightRas, reflected), 68)}>
                <Crosshair size={11} /> 聚焦压迫区
              </button>
            </div>
            <div className="mvd-pathology-note">
              <strong><Term text={mvdProfile.conditionName} /> · <Term text={mvdProfile.bannerLabel} /></strong>
              <p>{mvdProfile.primaryVesselsSummary}</p>
            </div>
          </div>
        )}
        {activeRec?.targetOverrideLabel && (
          <p className="override-banner"><Term text={activeRec.targetOverrideLabel} /></p>
        )}
      </section>
      <CoveragePanel {...{ approach, compareApproach, lesion, reflected }} />
      {recommendations.map((recommendation) => {
        const selected = approach.id === recommendation.approachId
        return (
          <button key={recommendation.approachId} className="approach-card" aria-pressed={selected}
            onClick={() => onSelect(recommendation.approachId)}>
            <span className="approach-heading">
              <span className={'rank rank-' + recommendation.rank}>{rankLabels[recommendation.rank]}</span>
              <strong><Term text={approachesById.get(recommendation.approachId)!.name} /></strong>
              <span className="score" aria-label="教学排序分">{recommendation.score}</span>
            </span>
            <span className="rationale">{recommendation.rationale}</span>
            {'prosForScenario' in recommendation && (
              <span className="tradeoffs">
                {recommendation.prosForScenario.slice(0, 3).map((item) =>
                  <span key={item}><b className="plus">+</b>{item}</span>)}
                {recommendation.consForScenario.slice(0, 3).map((item) =>
                  <span key={item}><b className="minus">−</b>{item}</span>)}
              </span>
            )}
          </button>
        )
      })}
      {!evaluation && <details className="clinical-details"><summary>解剖关系</summary>
        <Bullets items={scenario.keyAnatomicalRelations} />
      </details>}
    </>
  )
}

const poseSliders: { id: keyof PoseAdjust; label: string; limit: number }[] = [
  { id: 'turnDeg', label: '转头', limit: 60 },
  { id: 'extensionDeg', label: '仰俯', limit: 40 },
  { id: 'tiltDeg', label: '侧倾', limit: 35 },
]

function HeadPositioning({ allowMirror }: { allowMirror: boolean }) {
  const { positioningMode, setPositioningMode, poseAdjust, setPoseAdjust, resetPoseAdjust, mirrorSide, setMirrorSide } = useAppStore()
  return (
    <section className="clinical-section">
      <h3>头位摆位与微调</h3>
      <div className="pose-controls">
        <div className="pose-actions">
          <button className="chip" aria-pressed={positioningMode === 'anatomical'}
            onClick={() => setPositioningMode('anatomical')}>标准解剖位</button>
          <button className="chip" aria-pressed={positioningMode === 'surgical'}
            onClick={() => setPositioningMode('surgical')}>手术体位</button>
          <button className="chip" onClick={resetPoseAdjust}>重置微调</button>
          {allowMirror && (
            <button className="chip" aria-pressed={mirrorSide}
              onClick={() => setMirrorSide(!mirrorSide)}>{mirrorSide ? '当前：左侧镜像' : '切换左侧镜像'}</button>
          )}
        </div>
        {poseSliders.map(({ id, label, limit }) => {
          const value = poseAdjust[id]
          return (
            <label className="pose-slider" key={id}>
              <span>{label}</span>
              <input type="range" aria-label={label} min={-limit} max={limit} value={value}
                onChange={(event) => setPoseAdjust({ [id]: event.target.valueAsNumber })} />
              <output>{value > 0 ? '+' : ''}{value}°</output>
            </label>
          )
        })}
      </div>
    </section>
  )
}

function Craniotomy({ approach, reflected, allowMirror }: {
  approach: SurgicalApproach
  reflected: boolean
  allowMirror: boolean
}) {
  const {
    craniotomyOpen, setCraniotomyOpen, showIncision, setShowIncision, showLandmarks, setShowLandmarks,
    showSulcalKeypoints, setShowSulcalKeypoints, showGuideLines, setShowGuideLines, selectedLandmarkId, setSelectedLandmarkId, focusCameraOn,
    setSelectedIncisionVariantId,
  } = useAppStore()
  const selectedIncisionVariantId = useAppStore(selectIncisionVariantId)
  const variant = getIncisionVariant(approach, selectedIncisionVariantId)
  const { positioning, craniotomy } = approach
  const selectedCraniotomy = variant?.craniotomyOverride ?? craniotomy
  const incision = variant ?? approach.incision
  const hasVariants = approach.incisionVariants.length > 0
  const hasIncision = incision.pointsRas.length >= 2 || (variant?.secondaryPointsRas?.length ?? 0) >= 2
  const isEndonasal = approach.id === 'endoscopic-endonasal'
  const landmarks = CRANIOMETRIC_LANDMARKS.filter(({ id }) => craniotomy.landmarkIds.includes(id))
  const pearls = variant?.variantCraniotomyPearls ?? craniotomy.pearls
  const duralOpening = variant?.variantDuralOpening ?? craniotomy.duralOpening

  const categoryMeta = APPROACH_CATEGORIES[approach.category]

  return (
    <>
      <h2><Term text={approach.name} /></h2>
      {categoryMeta && <p className="approach-category-badge"><Term text={categoryMeta.name} /></p>}
      <div className="overlay-controls">
        <label><input type="checkbox" checked={showIncision} disabled={!hasIncision}
          onChange={(event) => setShowIncision(event.target.checked)} />{isEndonasal ? '显示经鼻入口' : '显示切口'}</label>
        <label><input type="checkbox" checked={craniotomyOpen} disabled={!selectedCraniotomy.boneFlapRas.length}
          onChange={(event) => setCraniotomyOpen(event.target.checked)} />骨窗开启</label>
        <label><input type="checkbox" checked={showLandmarks} onChange={(event) => setShowLandmarks(event.target.checked)} />
          颅骨标志点</label>
        <label><input type="checkbox" checked={showSulcalKeypoints} onChange={(event) => setShowSulcalKeypoints(event.target.checked)} />
          Ribas 脑沟点</label>
        <label><input type="checkbox" checked={showGuideLines} onChange={(event) => setShowGuideLines(event.target.checked)} />
          辅助虚线</label>
      </div>
      <HeadPositioning allowMirror={allowMirror} />
      <section className="clinical-section">
        <h3>体位与固定</h3>
        <p><Term text={positioning.position} /></p>
        <dl>
          <dt>头部旋转</dt><dd>{positioning.headRotation}</dd>
          <dt>头部倾斜</dt><dd>{positioning.headTilt}</dd>
          <dt>Mayfield 固定针</dt><dd><Bullets items={positioning.mayfieldPins} /></dd>
        </dl>
        <p className="muted">{positioning.notes}</p>
      </section>
      <section className="clinical-section">
        <h3>{hasVariants ? '皮肤切口变式' : '切口'}</h3>
        {hasVariants && (
          <div className="incision-variants" role="group" aria-label="皮肤切口变式">
            {approach.incisionVariants.map((item) => (
              <button key={item.id} type="button" className="chip incision-variant" aria-pressed={variant?.id === item.id}
                onClick={() => setSelectedIncisionVariantId(item.id, approach.id)}><Term text={item.name} /></button>
            ))}
          </div>
        )}
        <p>{incision.description}</p>
        {variant && (
          <>
            <h4><Term text={{ zh: '适应范围', en: 'Indications' }} /></h4><Bullets items={variant.indications} />
            <div className="tradeoffs incision-tradeoffs">
              {variant.advantages.map((item) => <span key={item}><b className="plus">+</b>{item}</span>)}
              {variant.limitations.map((item) => <span key={item}><b className="minus">−</b>{item}</span>)}
            </div>
          </>
        )}
        <h4><Term text={{ zh: '保护要点', en: 'Structures to protect' }} /></h4>
        <Bullets items={incision.protectivePearls} />
      </section>
      <section className="clinical-section">
        <h3>骨瓣与钻孔</h3><p>{selectedCraniotomy.sizeDescription}</p>
        {selectedCraniotomy.burrHolesRas.length > 0 && <p className="muted">图谱钻孔 {selectedCraniotomy.burrHolesRas.length} 处</p>}
        {selectedCraniotomy.boneDrillingLabel && (
          <p className="muted">磨除 / 咬平：<Term text={selectedCraniotomy.boneDrillingLabel} /></p>
        )}
        <Bullets items={pearls} />
        <h3>硬膜开放</h3><p>{duralOpening}</p>
      </section>
      {(landmarks.length > 0 || showSulcalKeypoints) && (
        <section className="clinical-section">
          <h3><Term text={{ zh: '标志点编号导览', en: 'Landmark tour' }} /></h3>
          <ul className="landmark-tour">
            {landmarks.map((lm, index) => {
              const active = selectedLandmarkId === lm.id
              return (
                <li key={lm.id}>
                  <button type="button" className="tour-item" aria-pressed={active} aria-label={`显示并定位到 ${lm.name.zh}`}
                    onClick={() => {
                      setSelectedLandmarkId(active ? null : lm.id)
                      if (!active) {
                        setShowLandmarks(true)
                        focusCameraOn(reflectRas(lm.ras, reflected), 155)
                      }
                    }}>
                    <span className="tour-badge">{index + 1}</span>
                    <span>
                      <strong><Term text={lm.name} /></strong>
                      <small>{lm.clinicalSignificance}</small>
                    </span>
                    <Crosshair size={13} />
                  </button>
                </li>
              )
            })}
            {showSulcalKeypoints && RIBAS_SULCAL_KEYPOINTS.map((kp) => {
              const active = selectedLandmarkId === kp.id
              return (
                <li key={kp.id}>
                  <button type="button" className="tour-item" aria-pressed={active} aria-label={`显示并定位到 ${kp.name.zh}`}
                    onClick={() => {
                      setSelectedLandmarkId(active ? null : kp.id)
                      if (!active) focusCameraOn(reflectRas(kp.ras, reflected), 150)
                    }}>
                    <span className="tour-badge sulcal">{kp.code}</span>
                    <span>
                      <strong><Term text={kp.name} /></strong>
                      <small>{kp.skullReference} · {kp.clinicalSignificance}</small>
                    </span>
                    <Crosshair size={13} />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )
}

function StructureList({ ids, risk = false, reflected = false }: { ids: string[]; risk?: boolean; reflected?: boolean }) {
  const setHoveredTarget = useAppStore((state) => state.setHoveredTarget)
  const focusedTarget = useAppStore((state) => state.focusedTarget)
  const setFocusedTarget = useAppStore((state) => state.setFocusedTarget)
  const focusCameraOn = useAppStore((state) => state.focusCameraOn)
  const { partBounds } = useAtlasLoadState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  if (!ids.length) return null
  const preferredSide = reflected ? 'left' : 'right'
  return (
    <div className="structure-section">
      <h4>{risk ? '风险结构' : '可见结构'}</h4>
      <ul>{ids.map((rawId) => {
        const id = mirrorStructureId(rawId, reflected)
        const item = structuresById.get(id)
        const rawParts = subpartsByParentId.get(id) ?? []
        const parts = [...rawParts].sort((a, b) => (a.side === preferredSide ? 0 : 1) - (b.side === preferredSide ? 0 : 1))
        const isGroupFocused = focusedTarget?.kind === 'structure' && focusedTarget.structureId === id
        const isAnyFocused = focusedTarget?.structureId === id
        const showBranches = parts.length > 0 && (expanded[id] || isAnyFocused)
        return item && (
          <li key={id}>
            <div className="structure-term-row">
              <button type="button" className={'structure-term' + (risk ? ' at-risk' : '') + (isAnyFocused ? ' is-focused' : '')}
                onPointerEnter={() => setHoveredTarget({ kind: 'structure', structureId: id })}
                onPointerLeave={() => setHoveredTarget(null)}
                onFocus={() => setHoveredTarget({ kind: 'structure', structureId: id })}
                onBlur={() => setHoveredTarget(null)}
                onClick={() => {
                  const next: SelectionTarget | null = isGroupFocused ? null : { kind: 'structure', structureId: id }
                  setFocusedTarget(next)
                  if (next) focusCameraOn(item.centroidRas, 185)
                }}>
                <span className="dot" /><Term text={item.name} />
              </button>
              {parts.length > 0 && (
                <button type="button" className="branch-toggle" aria-expanded={showBranches}
                  aria-label={`展开${item.name.zh}分支`}
                  onClick={() => setExpanded((prev) => ({ ...prev, [id]: !showBranches }))}>
                  <ChevronRight size={12} />分支
                </button>
              )}
            </div>
            {showBranches && (
              <div className="branch-chips structure-branch-chips">
                {parts.map((part) => {
                  const active = focusedTarget?.kind === 'part' && focusedTarget.partId === part.partId
                  return (
                    <button key={part.partId} type="button" className="chip branch-chip" aria-pressed={active}
                      onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: id, partId: part.partId })}
                      onPointerLeave={() => setHoveredTarget(null)}
                      onClick={() => {
                        const next: SelectionTarget | null = active ? null : { kind: 'part', structureId: id, partId: part.partId }
                        setFocusedTarget(next)
                        if (next) {
                          const bounds = partBounds.get(part.partId)
                          if (bounds) {
                            const dist = Math.min(185, Math.max(55, (Math.max(bounds.radiusMm, 4) * 1.2) / Math.tan((37 * Math.PI / 180) / 2)))
                            focusCameraOn(bounds.centroidRas, dist)
                          } else {
                            focusCameraOn(item.centroidRas, 185)
                          }
                        }
                      }}>
                      <Term text={part.name} />
                    </button>
                  )
                })}
              </div>
            )}
          </li>
        )
      })}</ul>
    </div>
  )
}

function References({ items }: { items: ReferenceCitation[] }) {
  const unique = [...new Map(items.map((item) => [item.source + item.chapterOrTopic, item])).values()]
  return (
    <details className="clinical-details">
      <summary>参考资料</summary>
      <ul className="citations">{unique.map((item) => (
        <li key={item.source + item.chapterOrTopic}><b>{item.source}</b>
          <span>{item.title}</span><span>{item.chapterOrTopic}</span>
        </li>
      ))}</ul>
    </details>
  )
}

function Corridor({ scenario, approach, steps, free, reflected }: {
  scenario: LesionScenario
  approach: SurgicalApproach
  steps: CorridorStep[]
  free: boolean
  reflected: boolean
}) {
  const { depthStepIndex, setDepthStepIndex, verifiedIds, setVerified } = useAppStore()
  const reviewItem = free ? approach : scenario
  const verified = reviewItem.reviewStatus === 'surgeon-verified' || verifiedIds.includes(reviewItem.id)
  const active = steps[depthStepIndex]

  const categoryMeta = APPROACH_CATEGORIES[approach.category]

  return (
    <>
      <h2><Term text={approach.name} /></h2>
      {categoryMeta && <p className="approach-category-badge"><Term text={categoryMeta.name} /></p>}
      <ol className="step-list">
        {steps.map((step, index) => (
          <li key={step.stepNumber}><button aria-pressed={depthStepIndex === index} className="step-card"
            onClick={() => setDepthStepIndex((index as typeof depthStepIndex))}>
            <span className="step-number">{String(step.stepNumber).padStart(2, '0')}</span>
            <span><strong><Term text={step.phase} /></strong><small>{step.description}</small></span>
          </button></li>
        ))}
      </ol>
      <div className="step-anatomy">
        <StructureList ids={active.visibleStructures} reflected={reflected} />
        <StructureList ids={active.structuresAtRisk} risk reflected={reflected} />
      </div>
      {(active.pearls.length > 0 || active.pitfalls.length > 0) && (
        <details className="clinical-details" key={approach.id + active.stepNumber}>
          <summary>解剖要点与易错点</summary>
          <h4>要点</h4><Bullets items={active.pearls} />
          <h4>易错点</h4><Bullets items={active.pitfalls} />
        </details>
      )}
      <References items={free ? approach.references : [...scenario.references, ...approach.references]} />
      <button className="review-button" aria-pressed={verified} disabled={reviewItem.reviewStatus === 'surgeon-verified'}
        onClick={() => setVerified(reviewItem.id, !verified)}>
        <BadgeCheck size={16} />{verified ? '已标记为临床复核' : '标记为临床已复核'}
      </button>
    </>
  )
}

export function RightClinicalPanel({ scenario, evaluation, approach, compareApproach, lesion, reflected, steps, showAnswers, open, onClose, onSelect }: {
  scenario: LesionScenario
  evaluation: SpatialEvaluationResult | null
  approach: SurgicalApproach
  compareApproach: SurgicalApproach | null
  lesion: CustomLesion
  reflected: boolean
  steps: CorridorStep[]
  showAnswers: boolean
  open: boolean
  onClose: () => void
  onSelect: (id: string) => void
}) {
  const { mode, activeRightTab, setActiveRightTab, selfTest } = useAppStore()
  const activeTabIndex = tabs.findIndex((tab) => tab.id === activeRightTab)

  if (!open) return null
  return (
    <aside className="right-panel dock" aria-label={mode === 'selftest' ? '自测考核' : '临床决策'}>
      <div className="panel-head">
        <h2>{mode === 'selftest' ? '自测考核' : '临床决策'}</h2>
        {mode === 'selftest' && <output className="quiz-score">{selfTest.correctCount} / {selfTest.completedCount}</output>}
        <button className="icon-button" aria-label="收起右栏" onClick={onClose}><X size={17} /></button>
      </div>
      {showAnswers && (
        <div className="clinical-tabs" role="tablist" aria-label="临床内容" onKeyDown={(event) => {
          const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
          if (!offset) return
          event.preventDefault()
          const next = tabs[(activeTabIndex + offset + tabs.length) % tabs.length]
          setActiveRightTab(next.id)
          document.getElementById('tab-' + next.id)?.focus()
        }}>
          {tabs.map((tab) => (
            <button key={tab.id} type="button" id={'tab-' + tab.id} role="tab" aria-controls="clinical-tab-content"
              aria-selected={activeRightTab === tab.id} tabIndex={activeRightTab === tab.id ? 0 : -1}
              onClick={() => setActiveRightTab(tab.id)}>{tab.label}</button>
          ))}
        </div>
      )}
      <div className="right-scroll">
        {mode === 'selftest' && <SelfTestOverlay scenario={scenario} onReveal={onSelect} />}
        {showAnswers && (
          <div id="clinical-tab-content" role="tabpanel" aria-labelledby={'tab-' + activeRightTab}>
            {activeRightTab === 'comparison' && <Comparison {...{ scenario, evaluation, approach, compareApproach, lesion, reflected, onSelect }} />}
            {activeRightTab === 'craniotomy' && <Craniotomy approach={approach} reflected={reflected} allowMirror={!evaluation} />}
            {activeRightTab === 'corridor' && <Corridor {...{ scenario, approach, steps, reflected }} free={!!evaluation} />}
          </div>
        )}
      </div>
    </aside>
  )
}
