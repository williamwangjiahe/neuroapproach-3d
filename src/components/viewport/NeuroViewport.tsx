import { Component, Fragment, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { CheckSquare, Crosshair, EyeOff, MonitorOff, RotateCcw, Ruler, X } from 'lucide-react'
import { subpartsById, subpartsByParentId } from '../../data/neurovascularSubparts'
import {
  isTargetMultiSelected, sameSelectionTarget, selectionTargetKey, useAppStore,
} from '../../store/useAppStore'
import type { CameraPreset, ClipPlaneMode, CorridorStep, CustomLesion, RasPoint3D, SelectionTarget, SurgicalApproach } from '../../types/neuro'
import { computeSurgeonCameraPose } from '../../utils/cameraCoordinates'
import { computeLocalClipPlane } from '../../utils/clippingPlane'
import { reflectRas, structuresById } from '../labData'
import { Term } from '../Term'
import { useAtlasLoadState } from './atlasLoader'
import type { SubpartBoundsRas } from './atlasLoader'
import { DepthScrubberBar } from './DepthScrubberBar'
import { getCorridorLengthMm, getCorridorWaypointsRas } from './surgicalGeometry'
import {
  CameraDepthBridge,
  computeRelativeSpatialDelta,
} from '../../utils/spatialRelation'
import { TriPlanarMiniView } from './TriPlanarMiniView'
import { LabelRegistry, ViewportLabelLayer } from './ViewportLabels'
import { AnnotationCanvas, ViewportTools } from './ViewportTools'

const NeuroCanvas = lazy(() => import('./NeuroCanvas'))

function computePartFocusDistance(bounds: SubpartBoundsRas | undefined, aspect = 16 / 9): number {
  if (!bounds) return 155
  const halfVFovRad = (37 * Math.PI / 180) / 2
  const halfHFovRad = Math.atan(Math.tan(halfVFovRad) * Math.max(aspect, 0.25))
  const effectiveHalfFov = Math.min(halfVFovRad, halfHFovRad)
  const fitted = (Math.max(bounds.radiusMm, 4) * 1.2) / Math.tan(effectiveHalfFov)
  return Math.min(360, Math.max(55, fitted))
}

function resolveTargetDisplay(target: SelectionTarget | null) {
  if (!target) return undefined
  if (target.kind === 'part') {
    const part = subpartsById.get(target.partId)
    if (part) return { ...part, parent: structuresById.get(part.parentId) }
  }
  const structure = structuresById.get(target.structureId)
  return structure ? { ...structure, parent: undefined } : undefined
}

function ViewportMessage({ children }: { children: ReactNode }) {
  return <div className="viewport-message" role="status">{children}</div>
}

class ViewportBoundary extends Component<{ children: ReactNode }, { failed: boolean; retryKey: number }> {
  state = { failed: false, retryKey: 0 }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed
      ? (
        <ViewportMessage>
          <MonitorOff size={20} />三维图谱加载失败。可继续使用切面与临床面板。
          <button type="button" className="chip" onClick={() =>
            this.setState(({ retryKey }) => ({ failed: false, retryKey: retryKey + 1 }))}>重试加载视口</button>
        </ViewportMessage>
      )
      : <Fragment key={this.state.retryKey}>{this.props.children}</Fragment>
  }
}

function CameraDepthBadge({ bridge, pairKey }: { bridge: CameraDepthBridge; pairKey: string }) {
  const depth = useSyncExternalStore(bridge.subscribe, () => bridge.get(pairKey))
  return depth ? <span className={`spatial-depth-badge is-${depth.relation}`}>{depth.label}</span> : null
}

function resolveSelectionTargetRasStrict(target: SelectionTarget, partBounds: ReadonlyMap<string, SubpartBoundsRas>) {
  return target.kind === 'part'
    ? partBounds.get(target.partId)?.centroidRas
    : structuresById.get(target.structureId)?.centroidRas
}

export function NeuroViewport({ approach, compareApproach, lesion, entry, steps, reflected, onCamera, cameraRevision }: {
  approach: SurgicalApproach
  compareApproach: SurgicalApproach | null
  lesion: CustomLesion
  entry: RasPoint3D | null
  steps: CorridorStep[]
  reflected: boolean
  onCamera: (preset: CameraPreset) => void
  cameraRevision: number
}) {
  const {
    mode, cameraPreset, depthStepIndex, depthRatio, hoveredTarget, setHoveredTarget,
    focusedTarget, setFocusedTarget, hiddenTargets, multiSelectedTargets,
    hideTarget, unhideTarget, unhideAllTargets, toggleMultiSelectTarget, selectMultiTargets, removeMultiSelectTarget, clearMultiSelectTargets,
    setMultiSelectAnchor, showMultiSelectRulers, setShowMultiSelectRulers,
    clipPlaneMode, clipPlanePosition, clipPlaneFlipped, clipKeepNeurovascular,
    setClipPlaneMode, setClipPlanePosition, setClipPlaneFlipped, setClipKeepNeurovascular, resetClipPlane,
    isolationLevel, setIsolationLevel, positioningMode, annotateMode, showCorridor, focusCameraOn,
  } = useAppStore()
  const [reducedMotion, setReducedMotion] = useState(false)
  const [webgl, setWebgl] = useState<boolean | null>(null)
  const { loaded, total, failed, partBounds, retryFailed } = useAtlasLoadState(webgl === true)
  const [rollNonce, setRollNonce] = useState(0)
  const rollDeltaRef = useRef(0)
  const viewportRef = useRef<HTMLElement | null>(null)
  const annotationRef = useRef<HTMLCanvasElement | null>(null)
  const captureRef = useRef<(() => string | null) | null>(null)
  const labelRegistry = useMemo(() => new LabelRegistry(), [])
  const cameraDepthBridge = useMemo(() => new CameraDepthBridge(), [])
  const [strokeColor, setStrokeColor] = useState('#C9A46A')
  const [clearNonce, setClearNonce] = useState(0)

  const rollView = useCallback((degrees: number) => {
    rollDeltaRef.current += degrees
    setRollNonce((value) => value + 1)
  }, [])

  function recenterSurgeonView() {
    rollDeltaRef.current = 0
    onCamera('surgeon-eye')
  }

  useEffect(() => {
    function handleRoll(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return
      const key = event.key.toLowerCase()
      if (key !== 'q' && key !== 'e') return
      event.preventDefault()
      rollView(key === 'q' ? -15 : 15)
    }
    window.addEventListener('keydown', handleRoll)
    return () => window.removeEventListener('keydown', handleRoll)
  }, [rollView])

  useEffect(() => {
    if (typeof window.WebGL2RenderingContext === 'undefined') {
      setWebgl(false)
    } else {
      // Construct the real renderer only once, when the browser supports WebGL 2.
      setWebgl(true)
    }
    const preference = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!preference) return
    const update = () => setReducedMotion(preference.matches)
    update()
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])

  const getViewportAspect = useCallback(() => {
    const el = viewportRef.current
    if (!el || el.clientHeight <= 0) return 16 / 9
    return el.clientWidth / el.clientHeight
  }, [])

  const hovered = useMemo(() => resolveTargetDisplay(hoveredTarget), [hoveredTarget])
  const focused = useMemo(() => resolveTargetDisplay(focusedTarget), [focusedTarget])
  const siblingParts = useMemo(
    () => (focusedTarget ? subpartsByParentId.get(focusedTarget.structureId) ?? [] : []),
    [focusedTarget],
  )
  const icaChainParts = useMemo(() => {
    if (focusedTarget?.kind !== 'part') return []
    const match = /^arteries_willis_anterior::(left|right)-ica-c[1-7]-/.exec(focusedTarget.partId)
    if (!match) return []
    const side = match[1]
    const allWillis = subpartsByParentId.get('arteries_willis_anterior') ?? []
    return allWillis
      .filter((part) => part.partId.startsWith(`arteries_willis_anterior::${side}-ica-c`))
      .sort((a, b) => a.partId.localeCompare(b.partId))
  }, [focusedTarget])
  const acaChainParts = useMemo(() => {
    if (focusedTarget?.kind !== 'part') return []
    const match = /^arteries_willis_anterior::(left|right)-aca-a[1-3]/.exec(focusedTarget.partId)
    if (!match) return []
    const side = match[1]
    const allWillis = subpartsByParentId.get('arteries_willis_anterior') ?? []
    return allWillis
      .filter((part) => part.partId.startsWith(`arteries_willis_anterior::${side}-aca-a`))
      .sort((a, b) => a.partId.localeCompare(b.partId))
  }, [focusedTarget])
  const mcaChainParts = useMemo(() => {
    if (!focusedTarget || (focusedTarget.structureId !== 'arteries_mca_left' && focusedTarget.structureId !== 'arteries_mca_right')) return []
    if (focusedTarget.kind !== 'part') return []
    const allMca = subpartsByParentId.get(focusedTarget.structureId) ?? []
    const mcaOrder = ['mca-m1', 'mca-superior-m2', 'mca-inferior-m2', 'mca-m3-frontal', 'mca-m3-rolandic', 'mca-m3-temporal', 'mca-m3-parietal', 'mca-m4-frontal', 'mca-m4-rolandic', 'mca-m4-temporal', 'mca-m4-parietal']
    const items = allMca.filter((part) => mcaOrder.some((slug) => part.partId.includes(`-${slug}`)))
    return items.sort((a, b) => {
      const ia = mcaOrder.findIndex((slug) => a.partId.includes(`-${slug}`))
      const ib = mcaOrder.findIndex((slug) => b.partId.includes(`-${slug}`))
      return ia - ib
    })
  }, [focusedTarget])
  const cortexLobeParts = useMemo(() => {
    if (!focusedTarget || (focusedTarget.structureId !== 'cortex_left' && focusedTarget.structureId !== 'cortex_right')) return []
    return subpartsByParentId.get(focusedTarget.structureId) ?? []
  }, [focusedTarget])
  const brainstemParts = useMemo(() => {
    if (!focusedTarget || focusedTarget.structureId !== 'brainstem') return []
    return subpartsByParentId.get('brainstem') ?? []
  }, [focusedTarget])
  const basalGangliaParts = useMemo(() => {
    if (!focusedTarget || (focusedTarget.structureId !== 'basal_ganglia_left' && focusedTarget.structureId !== 'basal_ganglia_right')) return []
    return subpartsByParentId.get(focusedTarget.structureId) ?? []
  }, [focusedTarget])
  const hippocampusParts = useMemo(() => {
    if (!focusedTarget || (focusedTarget.structureId !== 'hippocampus_left' && focusedTarget.structureId !== 'hippocampus_right')) return []
    return subpartsByParentId.get(focusedTarget.structureId) ?? []
  }, [focusedTarget])
  const ventricleParts = useMemo(() => {
    if (!focusedTarget || focusedTarget.structureId !== 'ventricles') return []
    return subpartsByParentId.get('ventricles') ?? []
  }, [focusedTarget])
  const callosumParts = useMemo(() => {
    if (!focusedTarget || focusedTarget.structureId !== 'corpus_callosum') return []
    return subpartsByParentId.get('corpus_callosum') ?? []
  }, [focusedTarget])
  const pituitaryParts = useMemo(() => {
    if (!focusedTarget || focusedTarget.structureId !== 'pituitary_sella') return []
    return subpartsByParentId.get('pituitary_sella') ?? []
  }, [focusedTarget])
  const cerebellumParts = useMemo(() => {
    if (!focusedTarget || focusedTarget.structureId !== 'cerebellum') return []
    return subpartsByParentId.get('cerebellum') ?? []
  }, [focusedTarget])
  const duraParts = useMemo(() => {
    if (!focusedTarget || focusedTarget.structureId !== 'dura_falx_tentorium') return []
    return subpartsByParentId.get('dura_falx_tentorium') ?? []
  }, [focusedTarget])
  const thalamusParts = useMemo(() => {
    if (!focusedTarget || (focusedTarget.structureId !== 'thalamus_left' && focusedTarget.structureId !== 'thalamus_right')) return []
    return subpartsByParentId.get(focusedTarget.structureId) ?? []
  }, [focusedTarget])
  const cervicalSpineParts = useMemo(() => {
    if (!focusedTarget || focusedTarget.structureId !== 'cervical_spine') return []
    return subpartsByParentId.get('cervical_spine') ?? []
  }, [focusedTarget])
  const hasDedicatedSubdivisionBar = cortexLobeParts.length > 0
    || brainstemParts.length > 0
    || basalGangliaParts.length > 0
    || thalamusParts.length > 0
    || hippocampusParts.length > 0
    || ventricleParts.length > 0
    || callosumParts.length > 0
    || pituitaryParts.length > 0
    || cerebellumParts.length > 0
    || duraParts.length > 0
    || cervicalSpineParts.length > 0
  const surgeon = !!entry && cameraPreset === 'surgeon-eye'
  const spatialComparisons = useMemo(() => {
    if (multiSelectedTargets.length < 2) return []
    const anchorTarget = multiSelectedTargets[0]
    const anchorRas = resolveSelectionTargetRasStrict(anchorTarget, partBounds)
    const anchorKey = selectionTargetKey(anchorTarget)
    return multiSelectedTargets.slice(1).flatMap((target) => {
      const display = resolveTargetDisplay(target)
      if (!display) return []
      const targetRas = resolveSelectionTargetRasStrict(target, partBounds)
      return [{
        pairKey: `${anchorKey}::${selectionTargetKey(target)}`,
        display,
        delta: anchorRas && targetRas ? computeRelativeSpatialDelta(anchorRas, targetRas) : null,
      }]
    })
  }, [multiSelectedTargets, partBounds])
  const depthMm = entry ? getCorridorLengthMm(approach, entry, lesion.centerRas, reflected) * depthRatio : 0
  const magnificationLabel = useMemo(() => {
    if (!entry || !surgeon) return '1.0×'
    return computeSurgeonCameraPose(entry, lesion.centerRas, reflectRas(approach.defaultCameraUpRas, reflected), depthRatio, lesion.radiusMm).magnificationLabel
  }, [approach.defaultCameraUpRas, depthRatio, entry, lesion.centerRas, lesion.radiusMm, reflected, surgeon])

  const clipSpec = useMemo(() => {
    if (clipPlaneMode === 'off' || (clipPlaneMode === 'corridor' && !entry)) return null
    const clipInput = {
      mode: clipPlaneMode,
      position: clipPlanePosition,
      flipped: clipPlaneFlipped,
      entryRas: entry ?? reflectRas(approach.defaultEntryRas, reflected),
      targetRas: lesion.centerRas,
      corridorWaypointsRas: clipPlaneMode === 'corridor' && entry
        ? getCorridorWaypointsRas(approach, entry, lesion.centerRas, reflected) : undefined,
    }
    return computeLocalClipPlane(clipInput)
  }, [clipPlaneMode, clipPlanePosition, clipPlaneFlipped, entry, approach, reflected, lesion.centerRas])
  const sliceCorridorWaypoints = useMemo(() => showCorridor && entry
    ? getCorridorWaypointsRas(approach, entry, lesion.centerRas, reflected) : undefined,
  [approach, entry, lesion.centerRas, reflected, showCorridor])

  function focusSelectionCamera(target: SelectionTarget) {
    if (target.kind === 'part') {
      const bounds = partBounds.get(target.partId)
      if (bounds) {
        focusCameraOn(bounds.centroidRas, computePartFocusDistance(bounds, getViewportAspect()))
      } else {
        const parent = structuresById.get(target.structureId)
        if (parent) focusCameraOn(parent.centroidRas, 185)
      }
      return
    }
    const structure = structuresById.get(target.structureId)
    if (structure) focusCameraOn(structure.centroidRas, 185)
  }

  return (
    <main ref={viewportRef} className="neuro-viewport" aria-label="三维解剖视窗" onPointerLeave={() => setHoveredTarget(null)}>
      {webgl === true && (
        <ViewportBoundary>
          <Suspense fallback={null}>
            <NeuroCanvas {...{ approach, compareApproach, lesion, entry, reflected, reducedMotion, cameraRevision, rollNonce, rollDeltaRef, captureRef, labelRegistry, cameraDepthBridge }}
              step={steps[depthStepIndex]}
              fallback={<ViewportMessage><MonitorOff size={20} />浏览器无法显示三维图谱。</ViewportMessage>} />
          </Suspense>
        </ViewportBoundary>
      )}
      {webgl === false && <ViewportMessage><MonitorOff size={20} />当前浏览环境需要 WebGL 2 才能显示三维图谱。</ViewportMessage>}
      <ViewportLabelLayer registry={labelRegistry} />
      {surgeon && webgl && <div className="ocular-mask" aria-hidden="true" />}
      <AnnotationCanvas active={annotateMode} strokeColor={strokeColor} canvasRef={annotationRef} clearNonce={clearNonce} />
      <div className="viewport-hud">
        <div className="viewport-meta">
          <span>MNI152 RAS+{reflected ? ' · 左侧镜像' : ''}</span>
          {entry && <strong><Term text={approach.shortName} /></strong>}
          {entry && positioningMode === 'surgical' && <small className="pose-badge">{approach.surgicalPose.summary}</small>}
        </div>
        <ViewportTools
          viewportRef={viewportRef}
          annotationRef={annotationRef}
          captureRef={captureRef}
          titleText={mode === 'selftest' && !entry ? '自测考核模式' : approach.name.zh}
          entry={entry}
          approachId={approach.id}
          strokeColor={strokeColor}
          onStrokeColor={setStrokeColor}
          onClearAnnotation={() => setClearNonce((v) => v + 1)}
        />
        {webgl === true && (loaded < total || failed > 0) && (
          <div className="viewport-glass atlas-loading-pill">
            {failed > 0 ? (
              <><span role="status">{failed} 个结构加载失败</span><button type="button" onClick={retryFailed}>重试加载</button></>
            ) : (
              <><span>正在加载三维图谱 {loaded}/{total}</span><progress aria-label="三维图谱加载进度" value={loaded} max={total} /></>
            )}
          </div>
        )}
        {surgeon && <div className="ocular-readout"><span>{magnificationLabel}</span><span>D {Math.round(depthMm)} mm</span></div>}
        <div className="viewport-hud-cards">
          {clipPlaneMode !== 'off' && (
            <div className="clip-plane-card viewport-glass" role="region" aria-label="交互式剖面切片控制">
              <div className="focus-card-head">
                <strong>剖面切片</strong>
                <div className="focus-card-actions">
                  <button type="button" className="chip focus-parent-chip" aria-pressed={clipPlaneFlipped}
                    title="反转剖切保留方向" onClick={() => setClipPlaneFlipped(!clipPlaneFlipped)}>反转</button>
                  <button type="button" className="chip focus-parent-chip"
                    onClick={() => { setClipPlanePosition(0.5); setClipPlaneFlipped(false) }}>重置</button>
                  <button type="button" className="icon-button" aria-label="关闭剖面切片"
                    onClick={() => resetClipPlane()}><X size={13} /></button>
                </div>
              </div>
              <div className="clip-mode-row" role="group" aria-label="剖面方向">
                {([
                  ['axial', '轴位'],
                  ['coronal', '冠位'],
                  ['sagittal', '矢状位'],
                  ['corridor', '沿走廊'],
                ] as [Exclude<ClipPlaneMode, 'off'>, string][]).map(([planeId, planeLabel]) => (
                  <button key={planeId} type="button" className="chip branch-chip"
                    disabled={planeId === 'corridor' && !entry}
                    title={planeId === 'corridor' && !entry ? '答题揭晓后开放沿走廊剖切' : undefined}
                    aria-pressed={clipPlaneMode === planeId} onClick={() => setClipPlaneMode(planeId)}>
                    {planeLabel}
                  </button>
                ))}
              </div>
              <label className="isolation-slider">
                <span>剖切深度</span>
                <input type="range" min={0} max={1} step={0.01} value={clipPlanePosition}
                  aria-label="剖切面深度位置" onChange={(event) => setClipPlanePosition(event.target.valueAsNumber)} />
                <output>{Math.round(clipPlanePosition * 100)}%</output>
              </label>
              {clipSpec && <div className="clip-readout">{clipSpec.label} · {clipSpec.keepSideLabel}</div>}
              <label className="clip-checkbox">
                <input type="checkbox" checked={clipKeepNeurovascular}
                  onChange={(event) => setClipKeepNeurovascular(event.target.checked)} />
                <span>保留血管神经完整显示</span>
              </label>
            </div>
          )}
          {focused && focusedTarget && (
            <div className="focus-card viewport-glass" role="region" aria-label="解剖结构聚焦控制">
              <div className="focus-card-head">
                <div>
                  <strong><Term text={focused.name} /></strong>
                  {focused.parent && <small className="focus-card-parent"><Term text={focused.parent.name} /></small>}
                </div>
                <div className="focus-card-actions">
                  <button type="button"
                    className={'chip focus-parent-chip' + (isolationLevel >= 0.99 ? ' is-solo-active' : '')}
                    title="一键独立显示选中结构并隐藏其余干扰"
                    aria-pressed={isolationLevel >= 0.99}
                    onClick={() => setIsolationLevel(isolationLevel >= 0.99 ? 0 : 1)}>独立显示</button>
                  {focusedTarget.kind === 'part' && (
                    <button type="button" className="chip focus-parent-chip" title="聚焦整个父级解剖组"
                      onClick={() => setFocusedTarget({ kind: 'structure', structureId: focusedTarget.structureId })}>整个结构</button>
                  )}
                  <button type="button" className="icon-button" title="加入或移出多选对比"
                    aria-pressed={isTargetMultiSelected(multiSelectedTargets, focusedTarget.structureId, focusedTarget.kind === 'part' ? focusedTarget.partId : undefined)}
                    onClick={() => toggleMultiSelectTarget(focusedTarget)}><CheckSquare size={13} /></button>
                  <button type="button" className="icon-button" title="隐藏此解剖结构"
                    onClick={() => hideTarget(focusedTarget)}><EyeOff size={13} /></button>
                  <button type="button" className="icon-button" aria-label="镜头聚焦到此结构" title="镜头聚焦到此结构"
                    onClick={() => focusSelectionCamera(focusedTarget)}><Crosshair size={13} /></button>
                  <button type="button" className="icon-button" aria-label="退出结构聚焦"
                    onClick={() => setFocusedTarget(null)}><X size={13} /></button>
                </div>
              </div>
              <p>{focused.clinicalNote}</p>
              <label className="isolation-slider">
                <span>结构孤立度</span>
                <input type="range" min={0} max={1} step={0.05} value={isolationLevel}
                  aria-label="结构孤立度" onChange={(event) => setIsolationLevel(event.target.valueAsNumber)} />
                <output>{Math.round(isolationLevel * 100)}%</output>
              </label>
              {icaChainParts.length === 7 && (
                <div className="ica-segment-bar">
                  <div className="ica-segment-head">
                    <span>颈内动脉 C1–C7 连续分段</span>
                    <button type="button" className="chip focus-parent-chip" title="高亮整条同侧颈内动脉"
                      onClick={() => selectMultiTargets(icaChainParts.map((part) => ({
                        kind: 'part' as const, structureId: part.parentId, partId: part.partId,
                      })))}>整条颈内动脉</button>
                  </div>
                  <div className="ica-segment-chips" role="group" aria-label="颈内动脉分段切换">
                    {icaChainParts.map((part, idx) => {
                      const active = focusedTarget.kind === 'part' && focusedTarget.partId === part.partId
                      return (
                        <button key={part.partId} type="button" className="chip branch-chip ica-seg-chip"
                          aria-pressed={active} title={part.name.zh}
                          onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}
                          onPointerLeave={() => setHoveredTarget(null)}
                          onClick={() => setFocusedTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}>
                          C{idx + 1}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {acaChainParts.length === 3 && (
                <div className="ica-segment-bar">
                  <div className="ica-segment-head">
                    <span>大脑前动脉 A1–A3 连续分段</span>
                    <button type="button" className="chip focus-parent-chip" title="高亮整条同侧大脑前动脉"
                      onClick={() => selectMultiTargets(acaChainParts.map((part) => ({
                        kind: 'part' as const, structureId: part.parentId, partId: part.partId,
                      })))}>整条大脑前动脉</button>
                  </div>
                  <div className="aca-segment-chips" role="group" aria-label="大脑前动脉分段切换">
                    {acaChainParts.map((part, idx) => {
                      const active = focusedTarget.kind === 'part' && focusedTarget.partId === part.partId
                      return (
                        <button key={part.partId} type="button" className="chip branch-chip ica-seg-chip"
                          aria-pressed={active} title={part.name.zh}
                          onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}
                          onPointerLeave={() => setHoveredTarget(null)}
                          onClick={() => setFocusedTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}>
                          A{idx + 1}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {mcaChainParts.length > 0 && (
                <div className="ica-segment-bar">
                  <div className="ica-segment-head">
                    <span>大脑中动脉 M1–M4 分段</span>
                    <button type="button" className="chip focus-parent-chip" title="高亮整侧大脑中动脉"
                      onClick={() => selectMultiTargets(mcaChainParts.map((part) => ({
                        kind: 'part' as const, structureId: part.parentId, partId: part.partId,
                      })))}>整侧大脑中动脉</button>
                  </div>
                  <div className="branch-chips" role="group" aria-label="大脑中动脉分段切换">
                    {mcaChainParts.map((part) => {
                      const active = focusedTarget.kind === 'part' && focusedTarget.partId === part.partId
                      const shortLabel = part.name.zh.replace(/^[左右]侧大脑中动脉\s*/, '')
                      return (
                        <button key={part.partId} type="button" className="chip branch-chip"
                          aria-pressed={active} title={part.name.zh}
                          onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}
                          onPointerLeave={() => setHoveredTarget(null)}
                          onClick={() => setFocusedTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}>
                          {shortLabel}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {cortexLobeParts.length > 0 && (
                <div className="ica-segment-bar">
                  <div className="ica-segment-head">
                    <span>大脑脑叶细分</span>
                    {focusedTarget.kind === 'part' && (
                      <button type="button" className="chip focus-parent-chip"
                        onClick={() => setFocusedTarget({ kind: 'structure', structureId: focusedTarget.structureId })}>整侧大脑皮质</button>
                    )}
                  </div>
                  <div className="lobe-segment-chips" role="group" aria-label="大脑脑叶切换">
                    {cortexLobeParts.map((part) => {
                      const active = focusedTarget.kind === 'part' && focusedTarget.partId === part.partId
                      const shortLabel = part.name.zh.replace(/^[左右]侧/, '')
                      return (
                        <button key={part.partId} type="button" className="chip branch-chip"
                          aria-pressed={active} title={part.name.zh}
                          onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}
                          onPointerLeave={() => setHoveredTarget(null)}
                          onClick={() => setFocusedTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}>
                          {shortLabel}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {brainstemParts.length > 0 && (
                <div className="ica-segment-bar">
                  <div className="ica-segment-head">
                    <span>脑干解剖分段</span>
                    {focusedTarget.kind === 'part' && (
                      <button type="button" className="chip focus-parent-chip"
                        onClick={() => setFocusedTarget({ kind: 'structure', structureId: 'brainstem' })}>整个脑干</button>
                    )}
                  </div>
                  <div className="dual-segment-chips" role="group" aria-label="脑干分段切换">
                    {brainstemParts.map((part) => {
                      const active = focusedTarget.kind === 'part' && focusedTarget.partId === part.partId
                      return (
                        <button key={part.partId} type="button" className="chip branch-chip ica-seg-chip"
                          aria-pressed={active} title={part.name.zh}
                          onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}
                          onPointerLeave={() => setHoveredTarget(null)}
                          onClick={() => setFocusedTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}>
                          {part.name.zh}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {thalamusParts.length > 0 && (
                <div className="ica-segment-bar">
                  <div className="ica-segment-head">
                    <span>丘脑解剖亚区</span>
                    <div className="focus-card-actions">
                      <button type="button" className="chip focus-parent-chip" title="加入多选对比丘脑亚区"
                        onClick={() => selectMultiTargets(thalamusParts.map((part) => ({
                          kind: 'part' as const, structureId: part.parentId, partId: part.partId,
                        })))}>整组对比</button>
                      {focusedTarget.kind === 'part' && (
                        <button type="button" className="chip focus-parent-chip"
                          onClick={() => setFocusedTarget({ kind: 'structure', structureId: focusedTarget.structureId })}>整侧丘脑</button>
                      )}
                    </div>
                  </div>
                  <div className="aca-segment-chips" role="group" aria-label="丘脑分区切换">
                    {thalamusParts.map((part) => {
                      const active = focusedTarget.kind === 'part' && focusedTarget.partId === part.partId
                      return (
                        <button key={part.partId} type="button" className="chip branch-chip ica-seg-chip"
                          aria-pressed={active} title={part.name.zh}
                          onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}
                          onPointerLeave={() => setHoveredTarget(null)}
                          onClick={() => setFocusedTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}>
                          {part.name.zh.replace(/^[左右]侧/, '')}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {cervicalSpineParts.length > 0 && (
                <div className="ica-segment-bar">
                  <div className="ica-segment-head">
                    <span>上颈椎与椎间盘分段</span>
                    {focusedTarget.kind === 'part' && (
                      <button type="button" className="chip focus-parent-chip"
                        onClick={() => setFocusedTarget({ kind: 'structure', structureId: 'cervical_spine' })}>整个上颈椎</button>
                    )}
                  </div>
                  <div className="branch-chips" role="group" aria-label="上颈椎分段切换">
                    {cervicalSpineParts.map((part) => {
                      const active = focusedTarget.kind === 'part' && focusedTarget.partId === part.partId
                      return (
                        <button key={part.partId} type="button" className="chip branch-chip"
                          aria-pressed={active} title={part.name.zh}
                          onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: 'cervical_spine', partId: part.partId })}
                          onPointerLeave={() => setHoveredTarget(null)}
                          onClick={() => setFocusedTarget({ kind: 'part', structureId: 'cervical_spine', partId: part.partId })}>
                          {part.name.zh}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {basalGangliaParts.length > 0 && (
                <div className="ica-segment-bar">
                  <div className="ica-segment-head">
                    <span>基底节核团细分</span>
                    <div className="focus-card-actions">
                      <button type="button" className="chip focus-parent-chip" title="加入多选对比整侧基底节核团"
                        onClick={() => selectMultiTargets(basalGangliaParts.map((part) => ({
                          kind: 'part' as const, structureId: part.parentId, partId: part.partId,
                        })))}>整组对比</button>
                      {focusedTarget.kind === 'part' && (
                        <button type="button" className="chip focus-parent-chip"
                          onClick={() => setFocusedTarget({ kind: 'structure', structureId: focusedTarget.structureId })}>整侧基底节</button>
                      )}
                    </div>
                  </div>
                  <div className="aca-segment-chips" role="group" aria-label="基底节核团切换">
                    {basalGangliaParts.map((part) => {
                      const active = focusedTarget.kind === 'part' && focusedTarget.partId === part.partId
                      return (
                        <button key={part.partId} type="button" className="chip branch-chip ica-seg-chip"
                          aria-pressed={active} title={part.name.zh}
                          onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}
                          onPointerLeave={() => setHoveredTarget(null)}
                          onClick={() => setFocusedTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}>
                          {part.name.zh.replace(/^[左右]侧/, '')}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {hippocampusParts.length > 0 && (
                <div className="ica-segment-bar">
                  <div className="ica-segment-head">
                    <span>海马与杏仁核细分</span>
                    <div className="focus-card-actions">
                      <button type="button" className="chip focus-parent-chip" title="加入多选对比海马与杏仁核"
                        onClick={() => selectMultiTargets(hippocampusParts.map((part) => ({
                          kind: 'part' as const, structureId: part.parentId, partId: part.partId,
                        })))}>整组对比</button>
                      {focusedTarget.kind === 'part' && (
                        <button type="button" className="chip focus-parent-chip"
                          onClick={() => setFocusedTarget({ kind: 'structure', structureId: focusedTarget.structureId })}>整侧边缘核团</button>
                      )}
                    </div>
                  </div>
                  <div className="dual-segment-chips" role="group" aria-label="海马与杏仁核切换">
                    {hippocampusParts.map((part) => {
                      const active = focusedTarget.kind === 'part' && focusedTarget.partId === part.partId
                      return (
                        <button key={part.partId} type="button" className="chip branch-chip ica-seg-chip"
                          aria-pressed={active} title={part.name.zh}
                          onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}
                          onPointerLeave={() => setHoveredTarget(null)}
                          onClick={() => setFocusedTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}>
                          {part.name.zh.replace(/^[左右]侧/, '')}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {ventricleParts.length > 0 && (
                <div className="ica-segment-bar">
                  <div className="ica-segment-head">
                    <span>脑室系统分部</span>
                    {focusedTarget.kind === 'part' && (
                      <button type="button" className="chip focus-parent-chip"
                        onClick={() => setFocusedTarget({ kind: 'structure', structureId: 'ventricles' })}>整个脑室系统</button>
                    )}
                  </div>
                  <div className="branch-chips" role="group" aria-label="脑室系统分部切换">
                    {ventricleParts.map((part) => {
                      const active = focusedTarget.kind === 'part' && focusedTarget.partId === part.partId
                      return (
                        <button key={part.partId} type="button" className="chip branch-chip"
                          aria-pressed={active} title={part.name.zh}
                          onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: 'ventricles', partId: part.partId })}
                          onPointerLeave={() => setHoveredTarget(null)}
                          onClick={() => setFocusedTarget({ kind: 'part', structureId: 'ventricles', partId: part.partId })}>
                          {part.name.zh.replace('侧脑室体部与前角', '侧脑室').replace('侧脑室', '')}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {callosumParts.length > 0 && (
                <div className="ica-segment-bar">
                  <div className="ica-segment-head">
                    <span>胼胝体与穹隆细分</span>
                    {focusedTarget.kind === 'part' && (
                      <button type="button" className="chip focus-parent-chip"
                        onClick={() => setFocusedTarget({ kind: 'structure', structureId: 'corpus_callosum' })}>整个结构</button>
                    )}
                  </div>
                  <div className="aca-segment-chips" role="group" aria-label="胼胝体与穹隆切换">
                    {callosumParts.map((part) => {
                      const active = focusedTarget.kind === 'part' && focusedTarget.partId === part.partId
                      return (
                        <button key={part.partId} type="button" className="chip branch-chip ica-seg-chip"
                          aria-pressed={active} title={part.name.zh}
                          onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: 'corpus_callosum', partId: part.partId })}
                          onPointerLeave={() => setHoveredTarget(null)}
                          onClick={() => setFocusedTarget({ kind: 'part', structureId: 'corpus_callosum', partId: part.partId })}>
                          {part.name.zh}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {pituitaryParts.length > 0 && (
                <div className="ica-segment-bar">
                  <div className="ica-segment-head">
                    <span>鞍区垂体细分</span>
                    {focusedTarget.kind === 'part' && (
                      <button type="button" className="chip focus-parent-chip"
                        onClick={() => setFocusedTarget({ kind: 'structure', structureId: 'pituitary_sella' })}>整个结构</button>
                    )}
                  </div>
                  <div className="dual-segment-chips" role="group" aria-label="垂体与垂体柄切换">
                    {pituitaryParts.map((part) => {
                      const active = focusedTarget.kind === 'part' && focusedTarget.partId === part.partId
                      return (
                        <button key={part.partId} type="button" className="chip branch-chip ica-seg-chip"
                          aria-pressed={active} title={part.name.zh}
                          onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: 'pituitary_sella', partId: part.partId })}
                          onPointerLeave={() => setHoveredTarget(null)}
                          onClick={() => setFocusedTarget({ kind: 'part', structureId: 'pituitary_sella', partId: part.partId })}>
                          {part.name.zh}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {cerebellumParts.length > 0 && (
                <div className="ica-segment-bar">
                  <div className="ica-segment-head">
                    <span>小脑解剖分区</span>
                    {focusedTarget.kind === 'part' && (
                      <button type="button" className="chip focus-parent-chip"
                        onClick={() => setFocusedTarget({ kind: 'structure', structureId: 'cerebellum' })}>整个小脑</button>
                    )}
                  </div>
                  <div className="aca-segment-chips" role="group" aria-label="小脑分区切换">
                    {cerebellumParts.map((part) => {
                      const active = focusedTarget.kind === 'part' && focusedTarget.partId === part.partId
                      return (
                        <button key={part.partId} type="button" className="chip branch-chip ica-seg-chip"
                          aria-pressed={active} title={part.name.zh}
                          onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: 'cerebellum', partId: part.partId })}
                          onPointerLeave={() => setHoveredTarget(null)}
                          onClick={() => setFocusedTarget({ kind: 'part', structureId: 'cerebellum', partId: part.partId })}>
                          {part.name.zh.replace('小脑半球', '半球').replace('小脑蚓部', '蚓部')}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {duraParts.length > 0 && (
                <div className="ica-segment-bar">
                  <div className="ica-segment-head">
                    <span>硬脑膜反折与颅底细分</span>
                    <div className="focus-card-actions">
                      <button type="button" className="chip focus-parent-chip" title="加入多选对比硬脑膜分部"
                        onClick={() => selectMultiTargets(duraParts.map((part) => ({
                          kind: 'part' as const, structureId: 'dura_falx_tentorium', partId: part.partId,
                        })))}>整组对比</button>
                      {focusedTarget.kind === 'part' && (
                        <button type="button" className="chip focus-parent-chip"
                          onClick={() => setFocusedTarget({ kind: 'structure', structureId: 'dura_falx_tentorium' })}>整个硬脑膜</button>
                      )}
                    </div>
                  </div>
                  <div className="branch-chips" role="group" aria-label="硬脑膜细分结构切换">
                    {duraParts.map((part) => {
                      const active = focusedTarget.kind === 'part' && focusedTarget.partId === part.partId
                      return (
                        <button key={part.partId} type="button" className="chip branch-chip"
                          aria-pressed={active} title={part.name.zh}
                          onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: 'dura_falx_tentorium', partId: part.partId })}
                          onPointerLeave={() => setHoveredTarget(null)}
                          onClick={() => setFocusedTarget({ kind: 'part', structureId: 'dura_falx_tentorium', partId: part.partId })}>
                          {part.name.zh}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {siblingParts.length > 0 && !hasDedicatedSubdivisionBar && (
                <div className="focus-branch-list" aria-label="同组细分分支">
                  <span>{focusedTarget.structureId.startsWith('cortex_') ? '同侧脑叶' : focusedTarget.structureId === 'brainstem' ? '脑干结构' : '同组分支'}</span>
                  <div className="branch-chips">
                    {siblingParts.map((part) => {
                      const active = focusedTarget.kind === 'part' && focusedTarget.partId === part.partId
                      return (
                        <button key={part.partId} type="button" className="chip branch-chip" aria-pressed={active}
                          onPointerEnter={() => setHoveredTarget({ kind: 'part', structureId: part.parentId, partId: part.partId })}
                          onPointerLeave={() => setHoveredTarget(null)}
                          onClick={() => {
                            const next: SelectionTarget = active
                              ? { kind: 'structure', structureId: part.parentId }
                              : { kind: 'part', structureId: part.parentId, partId: part.partId }
                            setFocusedTarget(next)
                          }}>
                          <Term text={part.name} />
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
          {multiSelectedTargets.length > 0 && (
            <div className="multi-select-card viewport-glass" role="region" aria-label="多选结构对比">
              <div className="focus-card-head">
                <strong>多选对比 · {multiSelectedTargets.length} 项</strong>
                <div className="focus-card-actions">
                  <button type="button" className="chip focus-parent-chip" title="显示或隐藏三维空间连线与方位差标尺"
                    aria-pressed={showMultiSelectRulers}
                    onClick={() => setShowMultiSelectRulers(!showMultiSelectRulers)}>
                    <Ruler size={11} /> 标尺
                  </button>
                  <button type="button" className="chip focus-parent-chip" title="隐藏非选中干扰结构"
                    onClick={() => setIsolationLevel(1)}>仅显已选</button>
                  <button type="button" className="chip focus-parent-chip"
                    onClick={() => clearMultiSelectTargets()}>清空</button>
                </div>
              </div>
              <label className="isolation-slider">
                <span>其余虚化</span>
                <input type="range" min={0} max={1} step={0.05} value={isolationLevel}
                  aria-label="多选背景虚化度" onChange={(event) => setIsolationLevel(event.target.valueAsNumber)} />
                <output>{Math.round(isolationLevel * 100)}%</output>
              </label>
              <div className="branch-chips">
                {multiSelectedTargets.map((target, index) => {
                  const display = resolveTargetDisplay(target)
                  if (!display) return null
                  return (
                    <span key={selectionTargetKey(target)} className={'selected-target-pill' + (index === 0 ? ' is-anchor' : '')}>
                      {index === 0 && <span className="anchor-badge">基准</span>}
                      <button type="button" className="chip branch-chip" aria-pressed="true"
                        onPointerEnter={() => setHoveredTarget(target)}
                        onPointerLeave={() => setHoveredTarget(null)}
                        onClick={() => setFocusedTarget(target)}>
                        <Term text={display.name} />
                      </button>
                      {index > 0 && (
                        <button type="button" className="pill-anchor-btn" title="设为空间对比基准"
                          onClick={() => setMultiSelectAnchor(target)}>设基准</button>
                      )}
                      <button type="button" className="icon-button pill-remove" aria-label={`移出对比 ${display.name.zh}`}
                        onClick={() => removeMultiSelectTarget(target)}><X size={11} /></button>
                    </span>
                  )
                })}
              </div>
              {spatialComparisons.length > 0 && (
                <div className="spatial-relation-list" aria-label="多选结构相对方位差">
                  {spatialComparisons.map((item) => (
                    <div key={item.pairKey} className="spatial-relation-row">
                      <div className="spatial-relation-head">
                        <span>{item.display.name.zh}</span>
                        <output>{item.delta ? `中心间距 ${item.delta.distanceMm.toFixed(1)} mm` : '坐标加载中'}</output>
                      </div>
                      {item.delta && (
                        <div className="spatial-relation-chips">
                          {item.delta.axes.length > 0 ? (
                            item.delta.axes.map((axis) => (
                              <span key={axis.axis} className="spatial-axis-chip">
                                {axis.directionLabel} {axis.deltaMm.toFixed(1)} mm
                              </span>
                            ))
                          ) : (
                            <span className="spatial-axis-chip">基本重合</span>
                          )}
                          <CameraDepthBadge bridge={cameraDepthBridge} pairKey={item.pairKey} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {hiddenTargets.length > 0 && (
            <div className="hidden-targets-tray viewport-glass" role="region" aria-label="已隐藏结构管理">
              <div className="focus-card-head">
                <strong>已隐藏 · {hiddenTargets.length} 项</strong>
                <button type="button" className="chip focus-parent-chip" onClick={() => unhideAllTargets()}>
                  <RotateCcw size={11} /> 全部恢复
                </button>
              </div>
              <div className="branch-chips">
                {hiddenTargets.map((target) => {
                  const display = resolveTargetDisplay(target)
                  if (!display) return null
                  return (
                    <button key={selectionTargetKey(target)} type="button" className="chip branch-chip"
                      title="点击恢复显示" onClick={() => unhideTarget(target)}>
                      <Term text={display.name} /> ↺
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
        {hovered && !sameSelectionTarget(hoveredTarget, focusedTarget) && <div role="tooltip" className="structure-tooltip viewport-glass">
          <strong><Term text={hovered.name} /></strong>
          {hovered.parent && <small className="focus-card-parent"><Term text={hovered.parent.name} /></small>}
          <p>{hovered.clinicalNote}</p>
        </div>}
      </div>
      <TriPlanarMiniView center={lesion.centerRas} entry={showCorridor ? entry : null}
        {...{ corridorWaypointsRas: sliceCorridorWaypoints }} />
      <div className="viewport-toolbar">
        <DepthScrubberBar {...{ steps, depthMm, onCamera, recenterSurgeonView }}
          showMirror={mode === 'study'} mirrored={reflected}
          compareApproachId={compareApproach?.id ?? null} onRoll={rollView} />
        <small className="atlas-attribution">左键 360° 旋转 · 中键拖动平移 · 滚轮缩放 · Q/E 滚转 · 单击聚焦或切换隐藏与多选对比 · 解剖网格: fsaverage5 · Harvard-Oxford · BodyParts3D (CC-BY-SA 2.1 JP)</small>
      </div>
    </main>
  )
}
