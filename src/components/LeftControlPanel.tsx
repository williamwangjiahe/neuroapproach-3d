import { BadgeCheck, Crosshair, Layers3, ListFilter, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react'
import { useState } from 'react'
import { ANATOMY_CATALOG, ANATOMY_LAYERS } from '../data/anatomyCatalog'
import { subpartsById, subpartsByParentId } from '../data/neurovascularSubparts'
import { LESION_SCENARIOS } from '../data/scenarios'
import { useAppStore } from '../store/useAppStore'
import type { AnatomyLayerId, ApproachRecommendation, LesionCategory, SelectionTarget, SpatialEvaluationResult } from '../types/neuro'
import { searchApproachesAndCategories } from '../utils/approachSearch'
import { matchesBilingualQuery } from '../utils/bilingual'
import { categoryLabels, lesionCategories, rasLimits } from './labData'
import { Term } from './Term'

const presets: { label: string; layers?: AnatomyLayerId[]; opacities?: Record<AnatomyLayerId, number> }[] = [
  { label: '标准透视' },
  { label: '颅骨体表', layers: ['skull'] },
  {
    label: '深部解剖',
    opacities: {
      skin: 0, skull: 0, cervical_spine: 0, dura: 0, cortex: 0.14,
      deep: 1, posterior_fossa: 0.88, arteries: 0.82, veins: 0.82, cranial_nerves: 0.88,
    },
  },
  { label: '纯血管神经', layers: ['arteries', 'veins', 'cranial_nerves'] },
  {
    label: '体表切口',
    opacities: {
      skin: 0.78, skull: 0.92, cervical_spine: 1, cortex: 0.25, arteries: 0.45,
      veins: 0.45, cranial_nerves: 0.45, dura: 0, deep: 0, posterior_fossa: 0,
    },
  },
]

const DEEP_SUBDIVISION_PARENTS = new Set([
  'ventricles',
  'basal_ganglia_left',
  'basal_ganglia_right',
  'thalamus_left',
  'thalamus_right',
  'hippocampus_left',
  'hippocampus_right',
  'corpus_callosum',
  'pituitary_sella',
  'cerebellum',
  'dura_falx_tentorium',
  'cervical_spine',
])

function Layers({ open, onToggle, effectiveLeft }: {
  open: boolean
  onToggle: (open: boolean) => void
  effectiveLeft: boolean
}) {
  const {
    layerVisibility, layerOpacity, setLayerVisibility, setLayerOpacity,
    focusedTarget, setFocusedTarget, hiddenTargets, multiSelectedTargets,
    hideTarget, unhideAllTargets, toggleMultiSelectTarget, clearMultiSelectTargets,
    isolationLevel, setIsolationLevel, showBilingual,
  } = useAppStore()
  const [finderQuery, setFinderQuery] = useState('')
  const trimmedFinder = finderQuery.trim()
  const selectedValue = focusedTarget?.kind === 'part' ? focusedTarget.partId : focusedTarget?.structureId ?? ''
  const cortexStructureId = effectiveLeft ? 'cortex_left' : 'cortex_right'
  const sidePrefix = effectiveLeft ? 'left' : 'right'
  const basalStructureId = effectiveLeft ? 'basal_ganglia_left' : 'basal_ganglia_right'
  const thalamusStructureId = effectiveLeft ? 'thalamus_left' : 'thalamus_right'
  const hippoStructureId = effectiveLeft ? 'hippocampus_left' : 'hippocampus_right'
  const cortexLobes = subpartsByParentId.get(cortexStructureId) ?? []
  const brainstemParts = subpartsByParentId.get('brainstem') ?? []
  const duraParts = subpartsByParentId.get('dura_falx_tentorium') ?? []
  const deepQuickTargets: { label: string; target: SelectionTarget }[] = [
    { label: '尾状核', target: { kind: 'part', structureId: basalStructureId, partId: `${basalStructureId}::caudate` } },
    { label: '壳核', target: { kind: 'part', structureId: basalStructureId, partId: `${basalStructureId}::putamen` } },
    { label: '苍白球', target: { kind: 'part', structureId: basalStructureId, partId: `${basalStructureId}::pallidum` } },
    { label: '丘脑', target: { kind: 'structure', structureId: thalamusStructureId } },
    { label: '丘脑枕', target: { kind: 'part', structureId: thalamusStructureId, partId: `${thalamusStructureId}::pulvinar` } },
    { label: '海马', target: { kind: 'part', structureId: hippoStructureId, partId: `${hippoStructureId}::hippocampus` } },
    { label: '杏仁核', target: { kind: 'part', structureId: hippoStructureId, partId: `${hippoStructureId}::amygdala` } },
    { label: '胼胝体', target: { kind: 'part', structureId: 'corpus_callosum', partId: 'corpus_callosum::corpus-callosum-rostrum-genu-body-and-splenium' } },
    { label: '穹隆', target: { kind: 'part', structureId: 'corpus_callosum', partId: `corpus_callosum::${sidePrefix}-fornix` } },
    { label: '侧脑室', target: { kind: 'part', structureId: 'ventricles', partId: `ventricles::${sidePrefix}-lateral-ventricle` } },
    { label: '颞角', target: { kind: 'part', structureId: 'ventricles', partId: `ventricles::${sidePrefix}-temporal-horn` } },
    { label: '第三脑室', target: { kind: 'part', structureId: 'ventricles', partId: 'ventricles::third-ventricle' } },
    { label: '第四脑室', target: { kind: 'part', structureId: 'ventricles', partId: 'ventricles::fourth-ventricle' } },
    { label: '垂体', target: { kind: 'part', structureId: 'pituitary_sella', partId: 'pituitary_sella::pituitary-gland' } },
    { label: '垂体柄', target: { kind: 'part', structureId: 'pituitary_sella', partId: 'pituitary_sella::infundibulum' } },
    { label: '松果体', target: { kind: 'structure', structureId: 'pineal' } },
  ]

  const filteredCatalog = ANATOMY_CATALOG.filter((item) => matchesBilingualQuery(item.name, trimmedFinder))
  const neurovascularGroups = ANATOMY_CATALOG
    .filter((item) => subpartsByParentId.has(item.id))
    .map((parent) => ({
      parent,
      parts: (subpartsByParentId.get(parent.id) ?? []).filter(
        (part) => !trimmedFinder || matchesBilingualQuery(part.name, trimmedFinder) || matchesBilingualQuery(parent.name, trimmedFinder),
      ),
    }))
    .filter((group) => group.parts.length > 0)

  function groupSuffix(parentId: string) {
    if (parentId === 'cortex_left' || parentId === 'cortex_right') return '脑叶'
    if (parentId === 'brainstem') return '分段'
    if (DEEP_SUBDIVISION_PARENTS.has(parentId)) return '细分'
    return '分支'
  }

  function isTargetActive(target: SelectionTarget) {
    if (!focusedTarget || focusedTarget.kind !== target.kind || focusedTarget.structureId !== target.structureId) return false
    return target.kind === 'structure' || (focusedTarget.kind === 'part' && focusedTarget.partId === target.partId)
  }

  function selectTarget(target: SelectionTarget) {
    setFocusedTarget(isTargetActive(target) ? null : target)
  }

  function selectSubpart(target: SelectionTarget) {
    selectTarget(target)
  }

  return (
    <details className="layers" open={open} onToggle={(event) => onToggle(event.currentTarget.open)}>
      <summary><Layers3 size={15} />图谱图层与结构检索</summary>
      <div className="layer-settings">
        <div className="structure-finder">
          <span>定位解剖结构</span>
          <input
            type="search"
            aria-label="筛选结构与神经血管分支"
            placeholder="筛选脑叶、深部核团、脑室或神经血管"
            value={finderQuery}
            onChange={(event) => setFinderQuery(event.target.value)}
          />
          <select
            aria-label="定位解剖结构"
            value={selectedValue}
            onChange={(event) => {
              const value = event.target.value
              if (!value) {
                setFocusedTarget(null)
                return
              }
              const part = subpartsById.get(value)
              if (part) {
                setFocusedTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })
                return
              }
              setFocusedTarget({ kind: 'structure', structureId: value })
            }}
          >
            <option value="">{showBilingual ? '全部显示 · All structures' : '全部显示'}</option>
            {filteredCatalog.map((item) => (
              <option key={item.id} value={item.id}>
                {showBilingual ? `${item.name.zh} · ${item.name.en}` : item.name.zh}
              </option>
            ))}
            {neurovascularGroups.map(({ parent, parts }) => {
              const suffix = groupSuffix(parent.id)
              return (
                <optgroup key={'group-' + parent.id} label={showBilingual ? `${parent.name.zh} · ${suffix}` : `${parent.name.zh}${suffix}`}>
                  {parts.map((part) => (
                    <option key={part.partId} value={part.partId}>
                      {showBilingual ? `${part.name.zh} · ${part.name.en}` : part.name.zh}
                    </option>
                  ))}
                </optgroup>
              )
            })}
          </select>
        </div>
        {(focusedTarget || hiddenTargets.length > 0 || multiSelectedTargets.length > 0) && (
          <div className="finder-actions">
            {focusedTarget && (
              <>
                <button type="button" className="chip reset-focus-chip" aria-pressed={isolationLevel >= 0.99}
                  onClick={() => setIsolationLevel(isolationLevel >= 0.99 ? 0 : 1)}>
                  独立显示
                </button>
                <button type="button" className="chip reset-focus-chip" onClick={() => setFocusedTarget(null)}>
                  <Crosshair size={12} />恢复全脑透明度
                </button>
                <button type="button" className="chip reset-focus-chip" onClick={() => toggleMultiSelectTarget(focusedTarget)}>
                  加入对比
                </button>
                <button type="button" className="chip reset-focus-chip" onClick={() => hideTarget(focusedTarget)}>
                  隐藏此项
                </button>
              </>
            )}
            {hiddenTargets.length > 0 && (
              <button type="button" className="chip reset-focus-chip" onClick={() => unhideAllTargets()}>
                恢复隐藏 {hiddenTargets.length}
              </button>
            )}
            {multiSelectedTargets.length > 0 && (
              <button type="button" className="chip reset-focus-chip" onClick={() => clearMultiSelectTargets()}>
                清空多选 {multiSelectedTargets.length}
              </button>
            )}
          </div>
        )}
        <div className="layer-presets">
          {presets.map(({ label, layers, opacities }) => (
            <button className="chip" key={label} onClick={() => {
              for (const layer of ANATOMY_LAYERS) {
                const opacity = opacities?.[layer.id]
                const visible = opacity !== undefined ? opacity > 0 : layers?.includes(layer.id) ?? layer.defaultVisible
                setLayerVisibility(layer.id, visible)
                setLayerOpacity(layer.id, opacity ?? (layers && visible ? 1 : layer.defaultOpacity))
              }
            }}>{label}</button>
          ))}
        </div>
        {ANATOMY_LAYERS.map((layer) => (
          <div key={layer.id} className="layer-group">
            <div className="layer-setting">
              <label><input type="checkbox" checked={layerVisibility[layer.id]}
                onChange={(event) => setLayerVisibility(layer.id, event.target.checked)} /><Term text={layer.label} /></label>
              <input type="range" min={0} max={1} step={0.01} value={layerOpacity[layer.id]}
                aria-label={layer.label.zh + '透明度'} onChange={(event) => setLayerOpacity(layer.id, event.target.valueAsNumber)} />
              <output>{Math.round(layerOpacity[layer.id] * 100)}%</output>
            </div>
            {layer.id === 'cortex' && cortexLobes.length > 0 && (
              <div className="layer-subchips" role="group" aria-label="大脑脑叶快速选择">
                {cortexLobes.map((lobe) => {
                  const active = focusedTarget?.kind === 'part' && focusedTarget.partId === lobe.partId
                  return (
                    <button key={lobe.partId} type="button" className="chip branch-chip" aria-pressed={active}
                      onClick={() => selectSubpart({ kind: 'part', structureId: lobe.parentId, partId: lobe.partId })}>
                      {lobe.name.zh.replace(/^[左右]侧/, '')}
                    </button>
                  )
                })}
              </div>
            )}
            {layer.id === 'cervical_spine' && (
              <div className="layer-subchips" role="group" aria-label="上颈椎骨性结构快速选择">
                <button type="button" className="chip branch-chip"
                  aria-pressed={isTargetActive({ kind: 'part', structureId: 'cervical_spine', partId: 'cervical_spine::c1-atlas' })}
                  onClick={() => selectSubpart({ kind: 'part', structureId: 'cervical_spine', partId: 'cervical_spine::c1-atlas' })}>
                  寰椎 C1
                </button>
                <button type="button" className="chip branch-chip"
                  aria-pressed={isTargetActive({ kind: 'part', structureId: 'cervical_spine', partId: 'cervical_spine::c2-axis' })}
                  onClick={() => selectSubpart({ kind: 'part', structureId: 'cervical_spine', partId: 'cervical_spine::c2-axis' })}>
                  枢椎 C2
                </button>
              </div>
            )}
            {layer.id === 'dura' && duraParts.length > 0 && (
              <div className="layer-subchips" role="group" aria-label="硬脑膜结构快速选择">
                {duraParts
                  .filter((part) => part.side === 'midline' || part.side === sidePrefix)
                  .map((part) => (
                    <button key={part.partId} type="button" className="chip branch-chip"
                      aria-pressed={focusedTarget?.kind === 'part' && focusedTarget.partId === part.partId}
                      onClick={() => selectSubpart({ kind: 'part', structureId: 'dura_falx_tentorium', partId: part.partId })}>
                      {part.name.zh.replace(/^[左右]侧/, '')}
                    </button>
                  ))}
              </div>
            )}
            {layer.id === 'deep' && (
              <div className="layer-subchips" role="group" aria-label="深部结构快速选择">
                {deepQuickTargets.map(({ label, target }) => (
                  <button key={target.kind === 'part' ? target.partId : target.structureId}
                    type="button" className="chip branch-chip" aria-pressed={isTargetActive(target)}
                    onClick={() => selectTarget(target)}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            {layer.id === 'posterior_fossa' && (
              <div className="layer-subchips" role="group" aria-label="脑干分段与小脑快速选择">
                {brainstemParts.map((part) => {
                  const active = focusedTarget?.kind === 'part' && focusedTarget.partId === part.partId
                  return (
                    <button key={part.partId} type="button" className="chip branch-chip" aria-pressed={active}
                      onClick={() => selectSubpart({ kind: 'part', structureId: 'brainstem', partId: part.partId })}>
                      {part.name.zh}
                    </button>
                  )
                })}
                <button type="button" className="chip branch-chip"
                  aria-pressed={focusedTarget?.kind === 'structure' && focusedTarget.structureId === 'cerebellum'}
                  onClick={() => {
                    const active = focusedTarget?.kind === 'structure' && focusedTarget.structureId === 'cerebellum'
                    setFocusedTarget(active ? null : { kind: 'structure', structureId: 'cerebellum' })
                  }}>
                  小脑
                </button>
                <button type="button" className="chip branch-chip"
                  aria-pressed={focusedTarget?.kind === 'part' && focusedTarget.partId === 'cerebellum::vermis-cerebellum'}
                  onClick={() => selectSubpart({ kind: 'part', structureId: 'cerebellum', partId: 'cerebellum::vermis-cerebellum' })}>
                  小脑蚓部
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </details>
  )
}

function FreeControls({ evaluation }: { evaluation: SpatialEvaluationResult }) {
  const { customLesion, setCustomLesion, showBilingual } = useAppStore()
  return (
    <div className="free-controls">
      <p className="muted">MNI152 RAS+ · mm</p>
      {(['X', 'Y', 'Z'] as const).map((axis, index) => (
        <label className="coordinate" key={axis}>
          <span>{axis}</span>
          <input type="range" min={rasLimits[index][0]} max={rasLimits[index][1]} step={1}
            value={customLesion.centerRas[index]} aria-label={axis + ' 坐标'} onChange={(event) => {
              const centerRas = [...customLesion.centerRas] as typeof customLesion.centerRas
              centerRas[index] = event.target.valueAsNumber
              setCustomLesion({ centerRas })
            }} />
          <output>{customLesion.centerRas[index]} mm</output>
        </label>
      ))}
      <label className="coordinate">
        <span>半径</span>
        <input aria-label="病灶半径" type="range" min={1} max={45} step={1} value={customLesion.radiusMm}
          onChange={(event) => setCustomLesion({ radiusMm: event.target.valueAsNumber })} />
        <output>{customLesion.radiusMm} mm</output>
      </label>
      <label className="category-select">病灶类型
        <select value={customLesion.category}
          onChange={(event) => setCustomLesion({ category: event.target.value as LesionCategory })}>
          {categoryLabels.map(([id, text]) =>
            <option value={id} key={id}>{showBilingual ? text.zh + ' ' + text.en : text.zh}</option>)}
        </select>
      </label>
      <section className="nearest">
        <h3>邻近图谱结构</h3>
        <p className="muted"><Term text={evaluation.region} /></p>
        {evaluation.isOutsideCranium && (
          <p className="outside-warning" role="status">当前坐标超出标准图谱颅腔范围，排序与净距仅作示意。</p>
        )}
        <ul>{evaluation.nearestStructures.map((item) => (
          <li key={item.structureId}><Term text={item.name} /><output>{item.distanceMm.toFixed(1)} mm</output></li>
        ))}</ul>
        <p className="muted">中心线或代表点到病灶中心距离</p>
      </section>
    </div>
  )
}

const rankLabels: Record<ApproachRecommendation['rank'], string> = {
  primary: '首选', alternative: '备选', conditional: '条件性',
}

export function LeftControlPanel({ collapsed, onToggle, evaluation }: {
  collapsed: boolean
  onToggle: () => void
  evaluation: SpatialEvaluationResult | null
}) {
  const { mode, selectedScenarioId, selectedApproachId, selectScenario, selectApproach, verifiedIds, customLesion, mirrorSide } = useAppStore()
  const effectiveLeft = evaluation ? customLesion.centerRas[0] < 0 : mirrorSide
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<LesionCategory | null>(null)
  const [layersOpen, setLayersOpen] = useState(false)
  const testing = mode === 'selftest'
  const trimmedQuery = query.trim()
  const results = LESION_SCENARIOS.filter((scenario) => (
    testing || ((!category || category === scenario.category) && [scenario.name, scenario.region, lesionCategories[scenario.category]]
      .some((term) => matchesBilingualQuery(term, trimmedQuery)))
  ))
  const approachMatches = !testing && trimmedQuery
    ? searchApproachesAndCategories(trimmedQuery)
    : { categories: [], approaches: [] }
  const hasApproachHits = approachMatches.categories.length > 0 || approachMatches.approaches.length > 0

  function openScenarioApproach(scenarioId: string, approachId: string) {
    selectScenario(scenarioId)
    selectApproach(approachId)
  }

  return (
    <aside className={'left-panel dock' + (collapsed ? ' is-collapsed' : '')} aria-label="病例与图层">
      <div className="panel-head">
        {!collapsed && <h2>{evaluation ? '自由定位' : testing ? '考核病例' : '教学病例'}</h2>}
        <button className="icon-button" aria-label={collapsed ? '展开左栏' : '收起左栏'} aria-expanded={!collapsed}
          onClick={onToggle}>{collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}</button>
      </div>
      {collapsed ? (
        <>
          <button className="icon-button rail-item" aria-label="展开病例控制" onClick={onToggle}><ListFilter size={17} /></button>
          <button className="icon-button rail-item" aria-label="展开图层控制" onClick={() => {
            setLayersOpen(true)
            onToggle()
          }}><Layers3 size={17} /></button>
        </>
      ) : (
        <>
          {evaluation ? <div className="left-scroll"><FreeControls evaluation={evaluation} /></div> : (
            <>
              {!testing && (
                <div className="scenario-filters">
                  <label className="search-field"><Search size={15} /><input type="search" aria-label="搜索病例"
                    placeholder="搜索病例、入路或解剖区域" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
                  <div className="filter-chips" aria-label="病灶筛选">
                    <button className="chip" aria-pressed={!category} onClick={() => setCategory(null)}>全部</button>
                    {categoryLabels.map(([id, label]) => (
                      <button className="chip" key={id} aria-pressed={category === id}
                        onClick={() => setCategory(id === category ? null : id)}>{label.zh}</button>
                    ))}
                  </div>
                </div>
              )}
              <div className="left-scroll">
                <p className="list-count">{results.length} 个病例</p>
                {results.length > 0 && (
                  <ul className="scenario-list">{results.map((scenario, index) => (
                    <li key={scenario.id}>
                      <button aria-current={scenario.id === selectedScenarioId ? 'true' : undefined}
                        onClick={() => selectScenario(scenario.id)}>
                        {testing ? '病例 ' + String(index + 1).padStart(2, '0') : <>
                          <strong><Term text={scenario.name} /></strong>
                          <small><Term text={scenario.region} /></small>
                          {(scenario.reviewStatus === 'surgeon-verified' || verifiedIds.includes(scenario.id)) &&
                            <span className="verified"><BadgeCheck size={13} />已复核</span>}
                        </>}
                      </button>
                    </li>
                  ))}</ul>
                )}
                {hasApproachHits && (
                  <section className="approach-search-results" aria-label="匹配经典入路">
                    {approachMatches.categories.map(({ category: cat, approaches: catApproaches, scenarios: catScenarios }) => (
                      <div key={'cat-' + cat.id} className="approach-hit-card">
                        <div className="approach-hit-head">
                          <strong><Term text={cat.name} /></strong>
                          <span className="approach-category-badge">入路分类 · {catApproaches.length} 条</span>
                        </div>
                        <div className="approach-scenario-links">
                          {catScenarios.map(({ scenario, recommendation }) => (
                            <button key={`cat-${cat.id}-${scenario.id}-${recommendation.approachId}`} type="button"
                              className="chip approach-link-chip"
                              aria-pressed={selectedScenarioId === scenario.id && selectedApproachId === recommendation.approachId}
                              onClick={() => openScenarioApproach(scenario.id, recommendation.approachId)}>
                              <Term text={scenario.name} /> · {rankLabels[recommendation.rank]}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    {approachMatches.approaches.map(({ approach, category: cat, scenarios }) => (
                      <div key={approach.id} className="approach-hit-card">
                        <div className="approach-hit-head">
                          <strong><Term text={approach.name} /></strong>
                          {cat && <span className="approach-category-badge"><Term text={cat.name} /></span>}
                        </div>
                        <div className="approach-scenario-links">
                          {scenarios.map(({ scenario, recommendation }) => (
                            <button key={`${approach.id}-${scenario.id}`} type="button"
                              className="chip approach-link-chip"
                              aria-pressed={selectedScenarioId === scenario.id && selectedApproachId === approach.id}
                              onClick={() => openScenarioApproach(scenario.id, approach.id)}>
                              <Term text={scenario.name} /> · {rankLabels[recommendation.rank]}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </section>
                )}
                {!results.length && !hasApproachHits && <p className="empty-state">没有匹配的病例或入路。</p>}
              </div>
            </>
          )}
          <Layers open={layersOpen} onToggle={setLayersOpen} effectiveLeft={effectiveLeft} />
        </>
      )}
    </aside>
  )
}
