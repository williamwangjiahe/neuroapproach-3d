import { Camera, CheckSquare, Contrast, Crosshair, Eraser, EyeOff, Link2, Maximize2, Minimize2, Pencil, RotateCcw, Scissors } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { selectIncisionVariantId, useAppStore } from '../../store/useAppStore'
import type { InteractionMode, RasPoint3D } from '../../types/neuro'

function buildShareHash(entry: RasPoint3D | null, approachId: string): string {
  const s = useAppStore.getState()
  const params = new URLSearchParams()
  params.set('mode', entry ? s.mode : 'selftest')
  params.set('scenario', s.selectedScenarioId)
  if (!entry) return '#' + params.toString()
  params.set('approach', s.selectedApproachId)
  if (s.mode === 'free') {
    const { centerRas: [x, y, z], radiusMm, category } = s.customLesion
    params.set('lx', String(x))
    params.set('ly', String(y))
    params.set('lz', String(z))
    params.set('lr', String(radiusMm))
    params.set('lc', category)
    params.set('fa', approachId)
  }
  const variantId = selectIncisionVariantId(s)
  if (variantId) params.set('variant', variantId)
  if (s.depthStepIndex > 0) params.set('step', String(s.depthStepIndex))
  if (s.mirrorSide) params.set('side', 'left')
  if (s.focusedTarget) {
    params.set('focus', s.focusedTarget.structureId)
    if (s.focusedTarget.kind === 'part') params.set('part', s.focusedTarget.partId)
  }
  if (s.selectedScenarioId === 'mvd-tn-hfs' && s.mvdSubtype === 'hfs') params.set('mvd', 'hfs')
  params.set('cam', s.cameraPreset)
  params.set('cm', s.clipPlaneMode)
  params.set('cp', String(s.clipPlanePosition))
  params.set('cf', s.clipPlaneFlipped ? '1' : '0')
  params.set('ck', s.clipKeepNeurovascular ? '1' : '0')
  const overlays = [
    s.showIncision && 'incision',
    s.craniotomyOpen && 'bone',
    s.showCorridor && 'corridor',
    s.showLandmarks && 'landmarks',
  ].filter(Boolean) as string[]
  if (overlays.length > 0) params.set('overlays', overlays.join(','))
  return '#' + params.toString()
}

const inkColors = [
  { id: '#C9A46A', label: '拉丝黄铜' },
  { id: '#F08A3C', label: '风险橙' },
  { id: '#5FB3B3', label: '走廊青' },
]

export function AnnotationCanvas({
  active,
  strokeColor,
  canvasRef,
  clearNonce,
}: {
  active: boolean
  strokeColor: string
  canvasRef: RefObject<HTMLCanvasElement | null>
  clearNonce: number
}) {
  const drawing = useRef(false)
  const last = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const surface = canvasRef.current
    if (!surface) return
    const syncSize = () => {
      const parent = surface.parentElement
      if (!parent) return
      const w = Math.max(1, parent.clientWidth)
      const h = Math.max(1, parent.clientHeight)
      if (surface.width !== w || surface.height !== h) {
        surface.width = w
        surface.height = h
      }
    }
    syncSize()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null
    if (observer && surface.parentElement) observer.observe(surface.parentElement)
    return () => observer?.disconnect()
  }, [canvasRef])

  useEffect(() => {
    const surface = canvasRef.current
    const ctx = surface?.getContext('2d')
    if (surface && ctx) ctx.clearRect(0, 0, surface.width, surface.height)
  }, [canvasRef, clearNonce])

  const getPoint = (clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect()
    return { x: clientX - rect.left, y: clientY - rect.top }
  }

  return (
    <canvas
      ref={canvasRef}
      className={'annotation-layer' + (active ? ' is-active' : '')}
      aria-label="教学批注画板"
      onPointerDown={active ? (event) => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture?.(event.pointerId)
        drawing.current = true
        last.current = getPoint(event.clientX, event.clientY)
      } : undefined}
      onPointerMove={active ? (event) => {
        if (!drawing.current || !last.current) return
        const ctx = canvasRef.current?.getContext('2d')
        if (!ctx) return
        const next = getPoint(event.clientX, event.clientY)
        ctx.strokeStyle = strokeColor
        ctx.lineWidth = 2.6
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.beginPath()
        ctx.moveTo(last.current.x, last.current.y)
        ctx.lineTo(next.x, next.y)
        ctx.stroke()
        last.current = next
      } : undefined}
      onPointerUp={active ? () => {
        drawing.current = false
        last.current = null
      } : undefined}
      onPointerCancel={active ? () => {
        drawing.current = false
        last.current = null
      } : undefined}
    />
  )
}

export function ViewportTools({
  viewportRef,
  annotationRef,
  captureRef,
  titleText,
  entry,
  approachId,
  strokeColor,
  onStrokeColor,
  onClearAnnotation,
}: {
  viewportRef: RefObject<HTMLElement | null>
  annotationRef: RefObject<HTMLCanvasElement | null>
  captureRef: RefObject<(() => string | null) | null>
  titleText: string
  entry: RasPoint3D | null
  approachId: string
  strokeColor: string
  onStrokeColor: (color: string) => void
  onClearAnnotation: () => void
}) {
  const {
    annotateMode, setAnnotateMode, interactionMode, setInteractionMode, hiddenTargets, multiSelectedTargets,
    depthCueEnabled, setDepthCueEnabled, clipPlaneMode, setClipPlaneMode,
  } = useAppStore()
  const [copyStatus, setCopyStatus] = useState<'已复制' | '复制失败' | null>(null)
  const copyTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [fullscreen, setFullscreen] = useState(false)

  const interactionModes: { id: InteractionMode; label: string; title: string; count?: number }[] = [
    { id: 'focus', label: '聚焦', title: '单击聚焦单个解剖结构' },
    { id: 'hide', label: '隐藏', title: '点击结构将其隐藏以逐层剥离', count: hiddenTargets.length },
    { id: 'multi', label: '多选', title: '勾选多个结构集中对比空间拓扑，或按住 Shift 点击', count: multiSelectedTargets.length },
  ]

  useEffect(() => {
    const onFsChange = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  useEffect(() => () => clearTimeout(copyTimeout.current), [])

  async function takeSnapshot() {
    const dataUrl = captureRef.current?.()
    if (!dataUrl) return
    const img = new Image()
    img.src = dataUrl
    await new Promise<void>((resolve) => {
      img.onload = () => resolve()
      img.onerror = () => resolve()
    })
    const out = document.createElement('canvas')
    const width = img.naturalWidth || 1200
    const height = img.naturalHeight || 720
    out.width = width
    out.height = height
    const ctx = out.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#0E0F11'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(img, 0, 0, width, height)
    if (annotationRef.current && annotationRef.current.width > 0 && annotationRef.current.height > 0) {
      ctx.drawImage(annotationRef.current, 0, 0, width, height)
    }
    ctx.fillStyle = 'rgba(14, 15, 17, 0.82)'
    ctx.fillRect(0, height - 34, width, 34)
    ctx.fillStyle = '#C9A46A'
    ctx.font = '14px "Microsoft YaHei UI", sans-serif'
    ctx.fillText(`NeuroApproach 3D · ${titleText}`, 16, height - 12)
    const link = document.createElement('a')
    link.href = out.toDataURL('image/png')
    link.download = `neuroapproach-${Date.now()}.png`
    link.click()
  }

  async function copyShareLink() {
    const hash = buildShareHash(entry, approachId)
    const { hostname, protocol, href } = window.location
    const base = protocol === 'http:' && (hostname === '127.0.0.1' || hostname === 'localhost')
      ? 'https://williamwangjiahe.github.io/neuroapproach-3d/' : href
    try {
      await navigator.clipboard.writeText(new URL(hash, base).href)
      if (window.location.href === href) window.history.replaceState(null, '', hash)
      setCopyStatus('已复制')
    } catch {
      setCopyStatus('复制失败')
    }
    clearTimeout(copyTimeout.current)
    copyTimeout.current = setTimeout(() => setCopyStatus(null), 1800)
  }

  function toggleFullscreen() {
    const el = viewportRef.current
    if (!el) return
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => undefined)
    } else {
      el.requestFullscreen?.().catch(() => undefined)
    }
  }

  return (
    <div className="viewport-tools viewport-glass" role="toolbar" aria-label="视口教学工具">
      <div className="interaction-mode-group" role="group" aria-label="点击交互模式">
        {interactionModes.map((item) => (
          <button key={item.id} type="button" className="tool-chip"
            aria-pressed={interactionMode === item.id} title={item.title}
            onClick={() => setInteractionMode(item.id)}>
            {item.id === 'focus' && <Crosshair size={13} />}
            {item.id === 'hide' && <EyeOff size={13} />}
            {item.id === 'multi' && <CheckSquare size={13} />}
            <span>{item.label}</span>
            {Boolean(item.count) && <em className="tool-count">{item.count}</em>}
          </button>
        ))}
      </div>
      <button type="button" className="tool-chip" aria-pressed={depthCueEnabled}
        title="开启或关闭视角景深衰减与边缘轮廓增强" onClick={() => setDepthCueEnabled(!depthCueEnabled)}>
        <Contrast size={13} /><span>景深着色</span>
      </button>
      <button type="button" className="tool-chip" aria-pressed={clipPlaneMode !== 'off'}
        title="开启或关闭三维交互式剖面切片" onClick={() => setClipPlaneMode(clipPlaneMode === 'off' ? 'axial' : 'off')}>
        <Scissors size={13} /><span>剖面切片</span>
      </button>
      <button type="button" className="tool-chip" aria-pressed={annotateMode}
        title="画笔批注模式" onClick={() => setAnnotateMode(!annotateMode)}>
        <Pencil size={13} /><span>{annotateMode ? '退出画笔' : '画笔批注'}</span>
      </button>
      {annotateMode && (
        <>
          <div className="ink-swatches" role="group" aria-label="画笔颜色">
            {inkColors.map((ink) => (
              <button key={ink.id} type="button" className="ink-dot" aria-label={ink.label}
                aria-pressed={strokeColor === ink.id} style={{ background: ink.id }}
                onClick={() => onStrokeColor(ink.id)} />
            ))}
          </div>
          <button type="button" className="tool-chip" title="清除批注" onClick={onClearAnnotation}>
            <Eraser size={13} /><span>清画板</span>
          </button>
        </>
      )}
      <button type="button" className="tool-chip" title="导出高清教学截图" onClick={takeSnapshot}>
        <Camera size={13} /><span>截图</span>
      </button>
      <button type="button" className="tool-chip" title="复制当前视角链接" onClick={copyShareLink}>
        <Link2 size={13} /><span aria-live="polite">{copyStatus ?? '分享'}</span>
      </button>
      <button type="button" className="tool-chip" title={fullscreen ? '退出全屏' : '全屏视口'} onClick={toggleFullscreen}>
        {fullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
        <span>{fullscreen ? '退出' : '全屏'}</span>
      </button>
      <button type="button" className="tool-chip" title="清除结构聚焦"
        onClick={() => {
          useAppStore.getState().setFocusedStructureId(null)
          useAppStore.getState().setSelectedLandmarkId(null)
        }}>
        <RotateCcw size={13} /><span>清聚焦</span>
      </button>
    </div>
  )
}
