import { CircleHelp, PanelRightOpen, RotateCcw } from 'lucide-react'
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { LeftControlPanel } from './components/LeftControlPanel'
import { RightClinicalPanel } from './components/RightClinicalPanel'
import { UserGuideModal } from './components/UserGuideModal'
import { RhotonChallengeTrigger } from './components/challenge/RhotonChallengeTrigger'
import {
  approachesById, categoryLabels, freeCorridorSteps, getIncisionVariant, mirrorStructureId, reflectRas, structuresById,
} from './components/labData'
import { NeuroViewport } from './components/viewport/NeuroViewport'
import { MVD_PROFILES } from './components/viewport/mvdDeformation'
import { getActiveEntryRas } from './components/viewport/surgicalGeometry'
import { LESION_SCENARIOS } from './data/scenarios'
import { subpartsById } from './data/neurovascularSubparts'
import { evaluateFreeLesion } from './engine/spatialAdvisor'
import { selectIncisionVariantId, useAppStore } from './store/useAppStore'
import type { AppMode, CameraPreset, ClipPlaneMode, CustomLesion } from './types/neuro'

const RhotonChallengeModal = lazy(() => import('./components/challenge/RhotonChallengeModal'))

const modes: { id: AppMode; label: string }[] = [
  { id: 'study', label: '场景学习' },
  { id: 'free', label: '自由定位' },
  { id: 'selftest', label: '自测考核' },
]

const drawerMedia = '(max-width: 1279px)'
const cameraPresets: readonly CameraPreset[] = ['overview', 'anterior', 'lateral', 'basal', 'posterior', 'surgeon-eye']
const clipModes: readonly ClipPlaneMode[] = ['off', 'axial', 'coronal', 'sagittal', 'corridor']

function readFiniteParam(params: URLSearchParams, key: string, fallback: number) {
  const raw = params.get(key)
  const value = raw?.trim() ? Number(raw) : NaN
  return Number.isFinite(value) ? value : fallback
}

export default function App() {
  const {
    mode, showBilingual, performanceMode, selectedScenarioId, selectedApproachId, customLesion, selfTest,
    mirrorSide, mvdSubtype, focusedTarget, annotateMode,
    setMode, setShowBilingual, setCameraPreset, setHoveredTarget, setFocusedTarget, setAnnotateMode,
    selectApproach, setDepthStepIndex,
    resetPoseAdjust, compareApproachId, setCompareApproachId, setPerformanceMode,
  } = useAppStore()
  const selectedIncisionVariantId = useAppStore(selectIncisionVariantId)
  const [leftCollapsed, setLeftCollapsed] = useState(() => window.matchMedia?.('(max-width: 760px)').matches ?? false)
  const [rightOpen, setRightOpen] = useState(() => !(window.matchMedia?.(drawerMedia).matches ?? false))
  const [guideOpen, setGuideOpen] = useState(false)
  const [challengeOpen, setChallengeOpen] = useState(false)
  const [cameraRevision, setCameraRevision] = useState(0)
  const [freeApproachId, setFreeApproachId] = useState<string | null>(null)

  useEffect(() => {
    function restoreShareHash() {
      const link = new URLSearchParams(window.location.hash.slice(1))
      if (!['mode', 'scenario', 'approach'].some((key) => link.has(key))) return

      const state = useAppStore.getState()
      const defaults = useAppStore.getInitialState()
      const nextMode = modes.find(({ id }) => id === link.get('mode'))?.id ?? 'study'
      const scenarioId = link.get('scenario') ?? defaults.selectedScenarioId
      const nextScenario = LESION_SCENARIOS.find(({ id }) => id === scenarioId) ?? LESION_SCENARIOS[0]
      // A self-test link opens a fresh question, including on same-page navigation.
      const params = nextMode === 'selftest' ? new URLSearchParams() : link
      const rawApproach = params.get('approach')
      const requestedApproach = nextScenario.id === 'insular-medial-temporal' && rawApproach === 'subtemporal-kawase'
        ? 'subtemporal' : rawApproach
      const scenarioApproach = nextScenario.recommendations.find(({ approachId }) => approachId === requestedApproach)
        ?? nextScenario.recommendations[0]

      state.selectScenario(nextScenario.id)
      if (nextMode === 'selftest') {
        state.resetSelfTestQuestion()
        setRightOpen(true)
      }
      state.setMode(nextMode)
      state.selectApproach(scenarioApproach.approachId)
      let activeApproachId = scenarioApproach.approachId
      if (nextMode === 'free') {
        const defaultLesion = defaults.customLesion
        const rawCategory = params.get('lc')
        const category = categoryLabels.find(([id]) => id === rawCategory)?.[0]
        const radiusMm = readFiniteParam(params, 'lr', defaultLesion.radiusMm)
        const lesion: CustomLesion = {
          centerRas: [
            readFiniteParam(params, 'lx', defaultLesion.centerRas[0]),
            readFiniteParam(params, 'ly', defaultLesion.centerRas[1]),
            readFiniteParam(params, 'lz', defaultLesion.centerRas[2]),
          ],
          radiusMm: radiusMm >= 0 ? radiusMm : defaultLesion.radiusMm,
          category: category ?? defaultLesion.category,
        }
        state.setCustomLesion(lesion)
        const options = evaluateFreeLesion(lesion.centerRas, lesion.radiusMm, lesion.category).recommendations
        activeApproachId = (options.find(({ approachId }) => approachId === params.get('fa')) ?? options[0]).approachId
        setFreeApproachId(activeApproachId)
      } else {
        setFreeApproachId(null)
      }

      const variant = getIncisionVariant(approachesById.get(activeApproachId)!, params.get('variant'))
      if (variant) state.setSelectedIncisionVariantId(variant.id, activeApproachId)
      const step = params.get('step')
      state.setDepthStepIndex(step === '1' ? 1 : step === '2' ? 2 : step === '3' ? 3 : 0)
      state.setMirrorSide(params.get('side') === 'left')
      const focus = params.get('focus')
      const part = params.get('part')
      state.setFocusedTarget(focus && structuresById.has(focus)
        ? part && subpartsById.get(part)?.parentId === focus
          ? { kind: 'part', structureId: focus, partId: part }
          : { kind: 'structure', structureId: focus }
        : null)
      state.setMvdSubtype(params.get('mvd') === 'hfs' ? 'hfs' : 'tn')
      const overlays = new Set(params.get('overlays')?.split(',').map((token) => token.trim()))
      state.setShowIncision(overlays.has('incision'))
      state.setCraniotomyOpen(overlays.has('bone'))
      state.setShowCorridor(overlays.has('corridor'))
      state.setShowLandmarks(overlays.has('landmarks'))
      state.setClipPlaneMode(clipModes.find((mode) => mode === params.get('cm')) ?? defaults.clipPlaneMode)
      const clipPosition = readFiniteParam(params, 'cp', defaults.clipPlanePosition)
      state.setClipPlanePosition(clipPosition >= 0 && clipPosition <= 1 ? clipPosition : defaults.clipPlanePosition)
      state.setClipPlaneFlipped(params.get('cf') === '1')
      state.setClipKeepNeurovascular(params.get('ck') !== '0')
      state.setCameraPreset(cameraPresets.find((preset) => preset === params.get('cam')) ?? defaults.cameraPreset)
      state.setHoveredTarget(null)
      useAppStore.setState({ cameraFocusTarget: null })
      setCameraRevision((value) => value + 1)
    }

    restoreShareHash()
    window.addEventListener('hashchange', restoreShareHash)
    return () => window.removeEventListener('hashchange', restoreShareHash)
  }, [])

  useEffect(() => {
    const query = window.matchMedia?.(drawerMedia)
    if (!query) return
    const update = (event: MediaQueryListEvent) => setRightOpen(!event.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      const target = event.target
      if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) {
        return
      }
      if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key === '?') {
        event.preventDefault()
        setChallengeOpen(false)
        setGuideOpen((open) => !open)
        return
      }
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'r') {
        event.preventDefault()
        setGuideOpen(false)
        setChallengeOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  const scenario = LESION_SCENARIOS.find(({ id }) => id === selectedScenarioId) ?? LESION_SCENARIOS[0]
  const evaluation = useMemo(() => mode === 'free'
    ? evaluateFreeLesion(customLesion.centerRas, customLesion.radiusMm, customLesion.category)
    : null, [customLesion, mode])
  const options = evaluation?.recommendations ?? scenario.recommendations
  const showAnswers = mode !== 'selftest' || selfTest.submitted
  const activeId = evaluation ? freeApproachId : showAnswers ? selectedApproachId : null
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
    if (scenario.id === 'mvd-tn-hfs') {
      const effectiveMvdSubtype = recommendation.approachId === 'far-lateral' ? 'hfs' : mvdSubtype
      base.centerRas = [...MVD_PROFILES[effectiveMvdSubtype].rezRightRas]
    } else if ('targetOverrideRas' in recommendation && recommendation.targetOverrideRas) {
      base.centerRas = [...recommendation.targetOverrideRas]
      base.domeDirectionRas = recommendation.domeDirectionRas
      if (recommendation.targetOverrideRadiusMm) base.radiusMm = recommendation.targetOverrideRadiusMm
    }
    if (mirrorSide) base.centerRas = reflectRas(base.centerRas, true)
    return base
  }, [customLesion, mirrorSide, mode, mvdSubtype, recommendation, scenario])

  const reflected = evaluation ? lesion.centerRas[0] < 0 : mirrorSide
  const entry = useMemo(() => showAnswers
    ? getActiveEntryRas(approach, selectedIncisionVariantId, reflected)
    : null, [approach, reflected, selectedIncisionVariantId, showAnswers])
  const steps = useMemo(() => {
    if (!showAnswers) return []
    if ('corridorSteps' in recommendation) return recommendation.corridorSteps.map((step) => ({
      ...step,
      visibleStructures: step.visibleStructures.map((id) => mirrorStructureId(id, reflected)),
      structuresAtRisk: step.structuresAtRisk.map((id) => mirrorStructureId(id, reflected)),
    }))
    return freeCorridorSteps(evaluation?.nearestStructures.map(({ structureId }) => structureId) ?? [])
  }, [evaluation, recommendation, reflected, showAnswers])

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
        if (challengeOpen) { setChallengeOpen(false); return }
        if (guideOpen) { setGuideOpen(false); return }
        if (annotateMode) { setAnnotateMode(false); return }
        if (focusedTarget) { setFocusedTarget(null); return }
        if (rightOpen && window.matchMedia?.(drawerMedia).matches) setRightOpen(false)
      }
    }}>
      <header className="top-bar">
        <div className="brand">
          <h1>NeuroApproach 3D</h1>
          <RhotonChallengeTrigger open={challengeOpen} onOpen={() => { setGuideOpen(false); setChallengeOpen(true) }} />
        </div>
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
          <button type="button" className="top-button" aria-label="使用说明" aria-haspopup="dialog"
            aria-expanded={guideOpen} title="使用说明 (?)" onClick={() => setGuideOpen(true)}>
            <CircleHelp size={15} /><span>使用说明</span>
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
      <UserGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
      {challengeOpen && (
        <Suspense fallback={null}>
          <RhotonChallengeModal open={challengeOpen} onClose={() => setChallengeOpen(false)} />
        </Suspense>
      )}
    </div>
  )
}
