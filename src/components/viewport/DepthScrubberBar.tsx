import { useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight, Microscope } from 'lucide-react'
import { useAppStore } from '../../store/useAppStore'
import type { CameraPreset, CorridorStep } from '../../types/neuro'
import { Term } from '../Term'

const cameras: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: '全景' },
  { id: 'anterior', label: '正位' },
  { id: 'lateral', label: '侧位' },
  { id: 'basal', label: '颅底' },
  { id: 'posterior', label: '后颅窝' },
  { id: 'surgeon-eye', label: '术者视角' },
]

export function DepthScrubberBar({ steps, depthMm, compareApproachId, showMirror = false, mirrored = false, onCamera, onRoll, recenterSurgeonView }: {
  steps: CorridorStep[]
  depthMm: number
  compareApproachId: string | null
  showMirror?: boolean
  mirrored?: boolean
  onCamera: (id: CameraPreset) => void
  onRoll: (degrees: number) => void
  recenterSurgeonView: () => void
}) {
  const {
    cameraPreset, depthStepIndex, setDepthStepIndex, positioningMode, setPositioningMode, showCorridor, setShowCorridor,
    showReachEnvelope, setShowReachEnvelope, setCompareApproachId, setMirrorSide,
  } = useAppStore()
  const active = steps[depthStepIndex]
  const surgical = positioningMode === 'surgical'
  const lastNormalPreset = useRef<Exclude<CameraPreset, 'surgeon-eye'>>('overview')

  useEffect(() => {
    if (cameraPreset !== 'surgeon-eye') lastNormalPreset.current = cameraPreset
  }, [cameraPreset])

  return (
    <div className="depth-bar viewport-glass">
      <div className="view-presets" role="group" aria-label="视角预设与操作">
        {cameras.filter(({ id }) => active || id !== 'surgeon-eye').map(({ id, label }) => (
          <button className={id === 'surgeon-eye' ? 'camera-preset surgeon-preset' : 'camera-preset'}
            key={id} aria-pressed={cameraPreset === id}
            onClick={() => onCamera(id === 'surgeon-eye' && cameraPreset === 'surgeon-eye' ? lastNormalPreset.current : id)}>
            {id === 'surgeon-eye' && <Microscope size={14} />}{label}
          </button>
        ))}
        {active && (
          <>
            <button className="camera-preset" aria-pressed={surgical}
              onClick={() => setPositioningMode(surgical ? 'anatomical' : 'surgical')}>手术体位</button>
            <button className="camera-preset" aria-pressed={showCorridor}
              onClick={() => setShowCorridor(!showCorridor)}>走廊</button>
            <button className="camera-preset reach-preset" aria-pressed={showReachEnvelope || !!compareApproachId}
              onClick={() => {
                setShowReachEnvelope(!(showReachEnvelope || compareApproachId))
                if (compareApproachId) setCompareApproachId(null)
              }}>覆盖范围</button>
            {showMirror && (
              <button className="camera-preset" aria-pressed={mirrored}
                onClick={() => setMirrorSide(!mirrored)}>左侧镜像</button>
            )}
          </>
        )}
        <button className="camera-preset roll-button" title="逆时针旋转视野 (Q)" aria-label="逆时针旋转视野"
          onClick={() => onRoll(-15)}>↺</button>
        <button className="camera-preset roll-button" title="顺时针旋转视野 (E)" aria-label="顺时针旋转视野"
          onClick={() => onRoll(15)}>↻</button>
        {active && cameraPreset === 'surgeon-eye' && (
          <button className="camera-preset" title="回正术者轴线" onClick={recenterSurgeonView}>回正轴线</button>
        )}
      </div>
      {active && (
        <div className="depth-controls">
          <button className="icon-button" aria-label="上一深度阶段" disabled={depthStepIndex === 0}
            onClick={() => setDepthStepIndex((depthStepIndex - 1) as typeof depthStepIndex)}><ChevronLeft size={15} /></button>
          <div className="depth-stages">
            <div className="depth-caption"><Term text={active.phase} /><output>D {Math.round(depthMm)} mm</output></div>
            <div className="depth-track" role="group" aria-label="通道深度阶段">
              {steps.map((step, index) => (
                <button aria-label={'阶段 ' + step.stepNumber + ' ' + step.phase.zh}
                  aria-pressed={index === depthStepIndex} className={index <= depthStepIndex ? 'reached' : ''}
                  key={step.stepNumber} onClick={() => setDepthStepIndex(index as typeof depthStepIndex)}>
                  <span />
                </button>
              ))}
            </div>
          </div>
          <button className="icon-button" aria-label="下一深度阶段" disabled={depthStepIndex === steps.length - 1}
            onClick={() => setDepthStepIndex((depthStepIndex + 1) as typeof depthStepIndex)}><ChevronRight size={15} /></button>
        </div>
      )}
    </div>
  )
}
