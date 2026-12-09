import { BadgeCheck, Crosshair, Layers3, ListFilter, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react'
import { useState } from 'react'
import { ANATOMY_CATALOG, ANATOMY_LAYERS } from '../data/anatomyCatalog'
import { LESION_SCENARIOS } from '../data/scenarios'
import { useAppStore } from '../store/useAppStore'
import type { AnatomyLayerId, LesionCategory, SpatialEvaluationResult } from '../types/neuro'
import { matchesBilingualQuery } from '../utils/bilingual'
import { categoryLabels, lesionCategories, rasLimits } from './labData'
import { Term } from './Term'

const presets: { label: string; layers?: AnatomyLayerId[]; opacities?: Record<AnatomyLayerId, number> }[] = [
  { label: '标准透视' },
  { label: '颅骨体表', layers: ['skull'] },
  { label: '纯血管神经', layers: ['arteries', 'veins', 'cranial_nerves'] },
  {
    label: '体表切口',
    opacities: {
      skin: 0.78, skull: 0.92, cervical_spine: 1, cortex: 0.25, arteries: 0.45,
      veins: 0.45, cranial_nerves: 0.45, dura: 0, deep: 0, posterior_fossa: 0,
    },
  },
]

function Layers({ open, onToggle }: { open: boolean; onToggle: (open: boolean) => void }) {
  const {
    layerVisibility, layerOpacity, setLayerVisibility, setLayerOpacity,
    focusedStructureId, setFocusedStructureId, focusCameraOn, showBilingual,
  } = useAppStore()
  return (
    <details className="layers" open={open} onToggle={(event) => onToggle(event.currentTarget.open)}>
      <summary><Layers3 size={15} />图谱图层与结构检索</summary>
      <div className="layer-settings">
        <label className="structure-finder">
          <span>定位解剖结构</span>
          <select
            aria-label="定位解剖结构"
            value={focusedStructureId ?? ''}
            onChange={(event) => {
              const id = event.target.value || null
              setFocusedStructureId(id)
              if (id) {
                const target = ANATOMY_CATALOG.find((item) => item.id === id)
                if (target) focusCameraOn(target.centroidRas, 185)
              }
            }}
          >
            <option value="">{showBilingual ? '全部显示 · All structures' : '全部显示'}</option>
            {ANATOMY_CATALOG.map((item) => (
              <option key={item.id} value={item.id}>
                {showBilingual ? `${item.name.zh} · ${item.name.en}` : item.name.zh}
              </option>
            ))}
          </select>
        </label>
        {focusedStructureId && (
          <button type="button" className="chip reset-focus-chip" onClick={() => setFocusedStructureId(null)}>
            <Crosshair size={12} />恢复全脑透明度
          </button>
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
          <div key={layer.id} className="layer-setting">
            <label><input type="checkbox" checked={layerVisibility[layer.id]}
              onChange={(event) => setLayerVisibility(layer.id, event.target.checked)} /><Term text={layer.label} /></label>
            <input type="range" min={0} max={1} step={0.01} value={layerOpacity[layer.id]}
              aria-label={layer.label.zh + '透明度'} onChange={(event) => setLayerOpacity(layer.id, event.target.valueAsNumber)} />
            <output>{Math.round(layerOpacity[layer.id] * 100)}%</output>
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
        <p className="muted">病灶中心到图谱连续中心线的距离</p>
      </section>
    </div>
  )
}

export function LeftControlPanel({ collapsed, onToggle, evaluation }: {
  collapsed: boolean
  onToggle: () => void
  evaluation: SpatialEvaluationResult | null
}) {
  const { mode, selectedScenarioId, selectScenario, verifiedIds } = useAppStore()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<LesionCategory | null>(null)
  const [layersOpen, setLayersOpen] = useState(false)
  const testing = mode === 'selftest'
  const results = LESION_SCENARIOS.filter((scenario) => (
    testing || ((!category || category === scenario.category) && [scenario.name, scenario.region, lesionCategories[scenario.category]]
      .some((term) => matchesBilingualQuery(term, query.trim())))
  ))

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
                    placeholder="搜索病例或解剖区域" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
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
                {!results.length && <p className="empty-state">没有匹配的病例。</p>}
              </div>
            </>
          )}
          <Layers open={layersOpen} onToggle={setLayersOpen} />
        </>
      )}
    </aside>
  )
}
