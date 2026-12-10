import { PanelRightOpen, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { LeftControlPanel } from './components/LeftControlPanel'
import { RightClinicalPanel } from './components/RightClinicalPanel'
import { approachesById, freeCorridorSteps, reflectRas } from './components/labData'
import { NeuroViewport } from './components/viewport/NeuroViewport'
import { MVD_PROFILES } from './components/viewport/mvdDeformation'
import { getActiveEntryRas } from './components/viewport/surgicalGeometry'
import { LESION_SCENARIOS } from './data/scenarios'
import { subpartsById } from './data/neurovascularSubparts'
import { evaluateFreeLesion } from './engine/spatialAdvisor'
import { selectIncisionVariantId, useAppStore } from './store/useAppStore'
import type { AppMode, CameraPreset, CustomLesion } from './types/neuro'

const modes: { id: AppMode; label: string }[] = [
  { id: 'study', label: '场景学习' },
  { id: 'free', label: '自由定位' },
  { id: 'selftest', label: '自测考核' },
]

const drawerMedia = '(max-width: 1279px)'

export default function App() {
  const {
    mode, showBilingual, performanceMode, selectedScenarioId, selectedApproachId, customLesion, selfTest,
    mirrorSide, mvdSubtype, focusedTarget, annotateMode,
    setMode, setShowBilingual, setCameraPreset, setHoveredTarget, setFocusedTarget, setAnnotateMode,
    selectScenario, selectApproach, setSelectedIncisionVariantId, setDepthStepIndex, setMirrorSide, setMvdSubtype,
    setShowIncision, setCraniotomyOpen, setShowCorridor, setShowLandmarks,
    resetPoseAdjust, compareApproachId, setCompareApproachId, setPerformanceMode,
  } = useAppStore()
  const selectedIncisionVariantId = useAppStore(selectIncisionVariantId)
  const [leftCollapsed, setLeftCollapsed] = useState(() => window.matchMedia?.('(max-width: 760px)').matches ?? false)
  const [rightOpen, setRightOpen] = useState(() => !(window.matchMedia?.(drawerMedia).matches ?? false))
  const [cameraRevision, setCameraRevision] = useState(0)
  const [freeApproachId, setFreeApproachId] = useState<string | null>(null)

  useEffect(() => {
    const raw = window.location.hash.replace(/^#/, '')
    if (!raw) return
    const params = new URLSearchParams(raw)
    const s = params.get('scenario')
    const rawApproach = params.get('approach')
    const a = s === 'insular-medial-temporal' && rawApproach === 'subtemporal-kawase' ? 'subtemporal' : rawApproach
    const v = params.get('variant')
    const st = params.get('step')
    const side = params.get('side')
    const focus = params.get('focus')
    const part = params.get('part')
    const mvd = params.get('mvd')
    if (s) selectScenario(s)
    if (a) selectApproach(a)
    if (v) setSelectedIncisionVariantId(v)
    if (st && ['0', '1', '2', '3'].includes(st)) setDepthStepIndex(Number(st) as 0 | 1 | 2 | 3)
    if (side === 'left') setMirrorSide(true)
    if (focus && part && subpartsById.get(part)?.parentId === focus) {
      setFocusedTarget({ kind: 'part', structureId: focus, partId: part })
    } else if (focus) {
      setFocusedTarget({ kind: 'structure', structureId: focus })
    }
    if (mvd === 'tn' || mvd === 'hfs') setMvdSubtype(mvd)
    if (params.has('overlays')) {
      const overlayTokens = new Set((params.get('overlays') ?? '').split(',').map((token) => token.trim()).filter(Boolean))
      setShowIncision(overlayTokens.has('incision'))
      setCraniotomyOpen(overlayTokens.has('bone'))
      setShowCorridor(overlayTokens.has('corridor'))
      setShowLandmarks(overlayTokens.has('landmarks'))
    }
    // Run once on initial mount to restore shared URL hash state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const query = window.matchMedia?.(drawerMedia)
    if (!query) return
    const update = (event: MediaQueryListEvent) => setRightOpen(!event.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  const scenario = LESION_SCENARIOS.find(({ id }) => id === selectedScenarioId) ?? LESION_SCENARIOS[0]
  const evaluation = useMemo(() => mode === 'free'
    ? evaluateFreeLesion(customLesion.centerRas, customLesion.radiusMm, customLesion.category)
    : null, [customLesion, mode])
  const options = evaluation?.recommendations ?? scenario.recommendations
  const activeId = evaluation ? freeApproachId : selectedApproachId
  const recommendation = options.find(({ approachId }) => approachId === activeId) ?? options[0]
  const approach = approachesById.get(recommendation.approachId)!
  const compareApproach = compareApproachId && compareApproachId !== approach.id
    ? approachesById.get(compareApproachId) ?? null : null
  useEffect(() => {
    if (compareApproachId === approach.id) setCompareApproachId(null)
  }, [approach.id, compareApproachId, setCompareApproachId])
  const previousApproachId = useRef(approach.id)
  useEffect(() => {
    if (previousApproachId.current !== approach.id) {
      previousApproachId.current = approach.id
      resetPoseAdjust()
    }
  }, [approach.id, resetPoseAdjust])
  const lesion = useMemo<CustomLesion>(() => {
    if (mode === 'free') return customLesion
    const base = {
      centerRas: [...scenario.lesionCenterRas] as [number, number, number],
      radiusMm: scenario.lesionRadiusMm,
      category: scenario.category,
      domeDirectionRas: scenario.domeDirectionRas,
    }
    if (scenario.id === 'mvd-tn-hfs' && recommendation.approachId === 'retrosigmoid') {
      base.centerRas = [...MVD_PROFILES[mvdSubtype].rezRightRas]
    } else if ('targetOverrideRas' in recommendation && recommendation.targetOverrideRas) {
      base.centerRas = [...recommendation.targetOverrideRas]
      if (recommendation.targetOverrideRadiusMm) base.radiusMm = recommendation.targetOverrideRadiusMm
    }
    if (mirrorSide) base.centerRas = reflectRas(base.centerRas, true)
    return base
  }, [customLesion, mirrorSide, mode, mvdSubtype, recommendation, scenario])

  const reflected = evaluation ? lesion.centerRas[0] < 0 : mirrorSide
  const showAnswers = mode !== 'selftest' || selfTest.submitted
  const entry = useMemo(() => showAnswers
    ? getActiveEntryRas(approach, selectedIncisionVariantId, reflected)
    : null, [approach, reflected, selectedIncisionVariantId, showAnswers])
  const steps = useMemo(() => {
    if (!showAnswers) return []
    if ('corridorSteps' in recommendation) return recommendation.corridorSteps
    return freeCorridorSteps(evaluation?.nearestStructures.map(({ structureId }) => structureId) ?? [])
  }, [evaluation, recommendation, showAnswers])

  function changeCamera(next: CameraPreset) {
    setCameraPreset(next)
    setHoveredTarget(null)
    setCameraRevision((value) => value + 1)
  }

  function selectMode(next: AppMode) {
    if (next === mode) return
    setMode(next)
    setDepthStepIndex(0)
    changeCamera('overview')
    if (next === 'selftest') setRightOpen(true)
  }

  function selectRoute(id: string) {
    if (evaluation) {
      if (approach.id === id) return
      setFreeApproachId(id)
      setDepthStepIndex(0)
    } else {
      selectApproach(id)
    }
    setHoveredTarget(null)
  }

  return (
    <div className="lab-app" data-bilingual={showBilingual ? 'on' : 'off'} onKeyDown={(event) => {
      if (event.key === 'Escape') {
        if (annotateMode) { setAnnotateMode(false); return }
        if (focusedTarget) { setFocusedTarget(null); return }
        if (rightOpen && window.matchMedia?.(drawerMedia).matches) setRightOpen(false)
      }
    }}>
      <header className="top-bar">
        <div className="brand"><h1>NeuroApproach 3D</h1><span>Rhoton 解剖实验室</span></div>
        <nav className="mode-switch" aria-label="学习模式">
          {modes.map(({ id, label }) =>
            <button key={id} aria-pressed={mode === id} onClick={() => selectMode(id)}>{label}</button>)}
        </nav>
        <div className="top-tools">
          <label className="bilingual-switch"><input type="checkbox" checked={showBilingual}
            onChange={(event) => setShowBilingual(event.target.checked)} />双语术语</label>
          <label className="bilingual-switch" title="适合核显或老旧电脑，降低画质以加快加载与旋转">
            <input type="checkbox" checked={performanceMode}
              onChange={(event) => setPerformanceMode(event.target.checked, true)} />流畅模式
          </label>
          <button className="top-button" aria-label="重置视角" onClick={() => changeCamera('overview')}>
            <RotateCcw size={15} /><span>重置视角</span>
          </button>
          <button className="top-button" aria-label={rightOpen ? '收起临床面板' : '打开临床面板'}
            aria-expanded={rightOpen} onClick={() => setRightOpen(!rightOpen)}>
            <PanelRightOpen size={16} /><span>{mode === 'selftest' ? '答题' : '临床面板'}</span>
          </button>
        </div>
      </header>

      <div className="lab-layout">
        <LeftControlPanel collapsed={leftCollapsed} onToggle={() => setLeftCollapsed(!leftCollapsed)} evaluation={evaluation} />
        <NeuroViewport {...{ approach, compareApproach, lesion, entry, steps, reflected, cameraRevision }} onCamera={changeCamera} />
        <RightClinicalPanel {...{ scenario, evaluation, approach, compareApproach, lesion, reflected, steps, showAnswers }} open={rightOpen}
          onClose={() => setRightOpen(false)} onSelect={selectRoute} />
      </div>
    </div>
  )
}
