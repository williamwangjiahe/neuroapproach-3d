import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Crosshair, MonitorOff, X } from 'lucide-react'
import { useAppStore } from '../../store/useAppStore'
import type { CameraPreset, CorridorStep, CustomLesion, RasPoint3D, SurgicalApproach } from '../../types/neuro'
import { computeSurgeonCameraPose } from '../../utils/cameraCoordinates'
import { reflectRas, structuresById } from '../labData'
import { Term } from '../Term'
import { useAtlasLoadState } from './atlasLoader'
import { DepthScrubberBar } from './DepthScrubberBar'
import { getCorridorLengthMm } from './surgicalGeometry'
import { TriPlanarMiniView } from './TriPlanarMiniView'
import { LabelRegistry, ViewportLabelLayer } from './ViewportLabels'
import { AnnotationCanvas, ViewportTools } from './ViewportTools'

const NeuroCanvas = lazy(() => import('./NeuroCanvas'))

function ViewportMessage({ children }: { children: ReactNode }) {
  return <div className="viewport-message" role="status">{children}</div>
}

class ViewportBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed
      ? <ViewportMessage><MonitorOff size={20} />三维图谱加载失败。可继续使用切面与临床面板。</ViewportMessage>
      : this.props.children
  }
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
    mode, cameraPreset, depthStepIndex, depthRatio, hoveredStructureId, setHoveredStructureId,
    focusedStructureId, setFocusedStructureId, isolationLevel, setIsolationLevel,
    positioningMode, annotateMode, focusCameraOn,
  } = useAppStore()
  const [reducedMotion, setReducedMotion] = useState(false)
  const [webgl, setWebgl] = useState<boolean | null>(null)
  const { loaded, total, failed, retryFailed } = useAtlasLoadState(webgl === true)
  const [rollNonce, setRollNonce] = useState(0)
  const rollDeltaRef = useRef(0)
  const viewportRef = useRef<HTMLElement | null>(null)
  const annotationRef = useRef<HTMLCanvasElement | null>(null)
  const captureRef = useRef<(() => string | null) | null>(null)
  const labelRegistry = useMemo(() => new LabelRegistry(), [])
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

  const hovered = hoveredStructureId ? structuresById.get(hoveredStructureId) : undefined
  const focused = focusedStructureId ? structuresById.get(focusedStructureId) : undefined
  const surgeon = !!entry && cameraPreset === 'surgeon-eye'
  const depthMm = entry ? getCorridorLengthMm(approach, entry, lesion.centerRas, reflected) * depthRatio : 0
  const magnificationLabel = useMemo(() => {
    if (!entry || !surgeon) return '1.0×'
    return computeSurgeonCameraPose(entry, lesion.centerRas, reflectRas(approach.defaultCameraUpRas, reflected), depthRatio, lesion.radiusMm).magnificationLabel
  }, [approach.defaultCameraUpRas, depthRatio, entry, lesion.centerRas, lesion.radiusMm, reflected, surgeon])

  return (
    <main ref={viewportRef} className="neuro-viewport" aria-label="三维解剖视窗" onPointerLeave={() => setHoveredStructureId(null)}>
      {webgl === true && (
        <ViewportBoundary>
          <Suspense fallback={null}>
            <NeuroCanvas {...{ approach, compareApproach, lesion, entry, reflected, reducedMotion, cameraRevision, rollNonce, rollDeltaRef, captureRef, labelRegistry }}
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
          titleText={approach.name.zh}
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
        {focused && (
          <div className="focus-card viewport-glass" role="region" aria-label="解剖结构聚焦控制">
            <div className="focus-card-head">
              <strong><Term text={focused.name} /></strong>
              <div className="focus-card-actions">
                <button type="button" className="icon-button" title="镜头聚焦到此结构"
                  onClick={() => focusCameraOn(focused.centroidRas, 185)}><Crosshair size={13} /></button>
                <button type="button" className="icon-button" aria-label="退出结构聚焦"
                  onClick={() => setFocusedStructureId(null)}><X size={13} /></button>
              </div>
            </div>
            <p>{focused.clinicalNote}</p>
            <label className="isolation-slider">
              <span>结构孤立度</span>
              <input type="range" min={0} max={1} step={0.05} value={isolationLevel}
                aria-label="结构孤立度" onChange={(event) => setIsolationLevel(event.target.valueAsNumber)} />
              <output>{Math.round(isolationLevel * 100)}%</output>
            </label>
          </div>
        )}
        {hovered && (!focused || hovered.id !== focused.id) && <div role="tooltip" className="structure-tooltip viewport-glass">
          <strong><Term text={hovered.name} /></strong><p>{hovered.clinicalNote}</p>
        </div>}
      </div>
      <TriPlanarMiniView center={lesion.centerRas} entry={entry} />
      <div className="viewport-toolbar">
        <DepthScrubberBar {...{ steps, depthMm, onCamera, recenterSurgeonView }}
          showMirror={mode === 'study'} mirrored={reflected}
          compareApproachId={compareApproach?.id ?? null} onRoll={rollView} />
        <small className="atlas-attribution">左键 360° 旋转 · 中键拖动平移 · 滚轮缩放 · Q/E 滚转 · 单击结构聚焦孤立 · 解剖网格: fsaverage5 · Harvard-Oxford · BodyParts3D (CC-BY-SA 2.1 JP)</small>
      </div>
    </main>
  )
}
