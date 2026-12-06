import { Canvas, events } from '@react-three/fiber'
import type { ComponentProps } from 'react'
import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { MonitorOff } from 'lucide-react'
import { ACESFilmicToneMapping } from 'three'
import { useAppStore } from '../../store/useAppStore'
import type { CameraPreset, CorridorStep, CustomLesion, RasPoint3D, SurgicalApproach } from '../../types/neuro'
import { distanceRasMm } from '../../utils/coordinates'
import { structuresById } from '../labData'
import { Term } from '../Term'
import { DepthScrubberBar } from './DepthScrubberBar'
import { TriPlanarMiniView } from './TriPlanarMiniView'

const NeuroScene = lazy(async () => {
  const { NeuroScene } = await import('./NeuroScene')
  return { default: NeuroScene }
})

const atlasEvents: NonNullable<ComponentProps<typeof Canvas>['events']> = (store) => ({
  ...events(store),
  filter: (hits) => hits.sort((a, b) => (
    a.distance + (a.object.userData.pickThrough ? 0.68 : 0)
    - (b.distance + (b.object.userData.pickThrough ? 0.68 : 0))
  )),
})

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
  const { cameraPreset, depthStepIndex, depthRatio, hoveredStructureId, setHoveredStructureId, positioningMode } = useAppStore()
  const [reducedMotion, setReducedMotion] = useState(false)
  const [webgl, setWebgl] = useState<boolean | null>(null)
  const [rollNonce, setRollNonce] = useState(0)
  const rollDeltaRef = useRef(0)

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
  const surgeon = !!entry && cameraPreset === 'surgeon-eye'
  const depthMm = entry ? distanceRasMm(entry, lesion.centerRas) * depthRatio : 0

  return (
    <main className="neuro-viewport" aria-label="三维解剖视窗" onPointerLeave={() => setHoveredStructureId(null)}>
      {webgl === true && (
        <ViewportBoundary>
          <Canvas dpr={[1, 2]} events={atlasEvents} camera={{ fov: 39, near: 0.025, far: 28, position: [-2.65, 1.88, 3] }}
            gl={{ antialias: true, toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
            fallback={<ViewportMessage><MonitorOff size={20} />浏览器无法显示三维图谱。</ViewportMessage>}
            onPointerMissed={() => setHoveredStructureId(null)}>
            <Suspense fallback={null}>
              <NeuroScene {...{ approach, compareApproach, lesion, entry, reflected, reducedMotion, cameraRevision, rollNonce, rollDeltaRef }}
                step={steps[depthStepIndex]} />
            </Suspense>
          </Canvas>
        </ViewportBoundary>
      )}
      {webgl === false && <ViewportMessage><MonitorOff size={20} />当前浏览环境需要 WebGL 2 才能显示三维图谱。</ViewportMessage>}
      {surgeon && webgl && <div className="ocular-mask" aria-hidden="true" />}
      <div className="viewport-hud">
        <div className="viewport-meta">
          <span>MNI152 RAS+</span>
          {entry && <strong><Term text={approach.shortName} /></strong>}
          {entry && positioningMode === 'surgical' && <small className="pose-badge">{approach.surgicalPose.summary}</small>}
        </div>
        {surgeon && <div className="ocular-readout"><span>×6</span><span>D {Math.round(depthMm)} mm</span></div>}
        {hovered && <div role="tooltip" className="structure-tooltip viewport-glass">
          <strong><Term text={hovered.name} /></strong><p>{hovered.clinicalNote}</p>
        </div>}
      </div>
      <TriPlanarMiniView center={lesion.centerRas} entry={entry} />
      <div className="viewport-toolbar">
        <DepthScrubberBar {...{ steps, depthMm, onCamera, recenterSurgeonView }} compareApproachId={compareApproach?.id ?? null} onRoll={rollView} />
        <small className="atlas-attribution">左键 360° 旋转 · 中键拖动平移 · 滚轮缩放 · Q/E 滚转 · 解剖网格: fsaverage5 · Harvard-Oxford · BodyParts3D (CC-BY-SA 2.1 JP)</small>
      </div>
    </main>
  )
}
