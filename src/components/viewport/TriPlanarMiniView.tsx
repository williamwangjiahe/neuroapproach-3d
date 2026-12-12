import { useEffect, useMemo, useRef } from 'react'
import type { PointerEvent } from 'react'
import { useAppStore } from '../../store/useAppStore'
import type { RasPoint3D } from '../../types/neuro'
import { projectRasToAxial, projectRasToCoronal, projectRasToSagittal, threeToRas } from '../../utils/coordinates'
import { rasLimits } from '../labData'
import { Term } from '../Term'
import { createCorridorCurve } from './surgicalGeometry'

export type SlicePlane = 'axial' | 'coronal' | 'sagittal'

/** The viewer owns projection, navigation, and overlays. A volume source paints the background. */
export interface VolumeSliceProvider {
  drawSlice(context: CanvasRenderingContext2D, slice: {
    plane: SlicePlane
    centerRas: RasPoint3D
    width: number
    height: number
    project: (point: RasPoint3D) => [number, number]
  }): void
}

const planes = [
  { id: 'axial', label: { zh: '轴位', en: 'Axial' }, axes: [0, 1], project: projectRasToAxial, edges: { left: 'R', right: 'L', top: 'A', bottom: 'P' } },
  { id: 'coronal', label: { zh: '冠位', en: 'Coronal' }, axes: [0, 2], project: projectRasToCoronal, edges: { left: 'R', right: 'L', top: 'S', bottom: 'I' } },
  { id: 'sagittal', label: { zh: '矢状位', en: 'Sagittal' }, axes: [1, 2], project: projectRasToSagittal, edges: { left: 'A', right: 'P', top: 'S', bottom: 'I' } },
] as const

const width = 112
const height = 87
const margin = 5

function scale([min, max]: readonly [number, number], length: number, reverse: boolean) {
  return {
    pixel: (value: number) => margin + (reverse ? (max - value) : (value - min)) / (max - min) * (length - 2 * margin),
    value: (pixel: number) => {
      const ratio = Math.max(0, Math.min(1, (pixel - margin) / (length - 2 * margin)))
      return Math.round(min + (reverse ? 1 - ratio : ratio) * (max - min))
    },
  }
}

const schematicSlices: VolumeSliceProvider = {
  drawSlice(context, { plane, centerRas, project }) {
    const axial = plane === 'axial'
    const sagittal = plane === 'sagittal'
    const sliceRatio = axial ? (centerRas[2] - 10) / 90 : sagittal ? centerRas[0] / 80 : (centerRas[1] + 20) / 100
    const size = Math.sqrt(Math.max(0.045, 1 - sliceRatio ** 2))
    const [cx, cy] = project([0, -17, 12])
    const rx = (sagittal ? 45 : 43) * size
    const ry = (axial ? 35 : 34) * size

    const contour = (factor: number, fill: string, stroke: string, organic: boolean) => {
      context.beginPath()
      for (let index = 0; index <= 80; index++) {
        const angle = index / 80 * Math.PI * 2
        const variation = organic ? 1 + 0.045 * Math.sin(angle * 7) + 0.035 * Math.cos(angle * 11) : 1
        const x = cx + Math.cos(angle) * rx * factor * variation
        const y = cy + Math.sin(angle) * ry * factor * variation
        if (index === 0) context.moveTo(x, y)
        else context.lineTo(x, y)
      }
      context.closePath()
      context.fillStyle = fill
      context.strokeStyle = stroke
      context.fill()
      context.stroke()
    }

    context.lineWidth = 1
    contour(1, '#292724', '#887c66', false)
    contour(0.89, '#3a302f', '#b09386', true)
    contour(0.71, '#312929', '#5b4945', true)
    context.beginPath()
    if (sagittal) {
      context.ellipse(cx + rx * 0.54, cy + ry * 0.43, rx * 0.27, ry * 0.25, 0, 0, Math.PI * 2)
      context.moveTo(cx - rx * 0.47, cy)
      context.bezierCurveTo(cx - rx * 0.4, cy - ry * 0.5, cx + rx * 0.28, cy - ry * 0.4, cx + rx * 0.39, cy)
    } else {
      context.moveTo(cx, cy - ry * 0.85)
      context.lineTo(cx, cy + ry * 0.84)
      context.moveTo(cx - rx * 0.43, cy - ry * 0.17)
      context.quadraticCurveTo(cx - rx * 0.1, cy + ry * 0.25, cx - 3, cy - ry * 0.1)
      context.moveTo(cx + rx * 0.43, cy - ry * 0.17)
      context.quadraticCurveTo(cx + rx * 0.1, cy + ry * 0.25, cx + 3, cy - ry * 0.1)
    }
    context.strokeStyle = '#86716b'
    context.stroke()
  },
}

function MiniSlice({ config, center, corridorPoints, provider }: {
  config: (typeof planes)[number]
  center: RasPoint3D
  corridorPoints: RasPoint3D[]
  provider: VolumeSliceProvider
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const free = useAppStore((state) => state.mode === 'free')
  const setCustomLesion = useAppStore((state) => state.setCustomLesion)
  const [horizontalAxis, verticalAxis] = config.axes
  const horizontal = useMemo(() => scale(rasLimits[horizontalAxis], width, true), [horizontalAxis])
  const vertical = useMemo(() => scale(rasLimits[verticalAxis], height, true), [verticalAxis])

  useEffect(() => {
    if (typeof CanvasRenderingContext2D === 'undefined') return
    const surface = canvas.current
    const context = surface?.getContext('2d')
    if (!surface || !context) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    surface.width = width * dpr
    surface.height = height * dpr
    context.scale(dpr, dpr)
    context.fillStyle = '#101113'
    context.fillRect(0, 0, width, height)
    const project = (point: RasPoint3D): [number, number] => {
      const [x, y] = config.project(point)
      return [horizontal.pixel(x), vertical.pixel(y)]
    }
    provider.drawSlice(context, { plane: config.id, centerRas: center, width, height, project })
    const [x, y] = project(center)
    if (corridorPoints.length > 1) {
      context.beginPath()
      context.moveTo(...project(corridorPoints[0]))
      for (let i = 1; i < corridorPoints.length; i++) context.lineTo(...project(corridorPoints[i]))
      context.strokeStyle = '#5FB3B3'
      context.stroke()
    }
    context.beginPath()
    context.moveTo(x - 7, y)
    context.lineTo(x + 7, y)
    context.moveTo(x, y - 7)
    context.lineTo(x, y + 7)
    context.strokeStyle = '#C9A46A'
    context.stroke()
    context.fillStyle = '#C9A46A'
    context.fillRect(x - 1, y - 1, 2, 2)
    context.font = '8px Consolas, monospace'
    context.fillStyle = '#a3a09a'
    context.fillText(config.edges.left, 3, height / 2 + 3)
    context.fillText(config.edges.right, width - 8, height / 2 + 3)
    context.fillText(config.edges.top, width / 2 - 3, 9)
    context.fillText(config.edges.bottom, width / 2 - 3, height - 3)
  }, [center, config, corridorPoints, horizontal, provider, vertical])

  function place(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const centerRas = [...center] as RasPoint3D
    centerRas[config.axes[0]] = horizontal.value((event.clientX - rect.left) / rect.width * width)
    centerRas[config.axes[1]] = vertical.value((event.clientY - rect.top) / rect.height * height)
    setCustomLesion({ centerRas })
  }

  return (
    <figure className="mini-slice">
      <canvas aria-label={config.label.zh + ' MNI152 示意切面'} width={width} height={height}
        className={free ? 'slice-editable' : ''} ref={canvas}
        onPointerDown={free ? (event) => {
          if (event.button !== 0) return
          event.currentTarget.setPointerCapture?.(event.pointerId)
          place(event)
        } : undefined}
        onPointerMove={free ? (event) => {
          if (event.currentTarget.hasPointerCapture?.(event.pointerId)) place(event)
        } : undefined} />
      <figcaption><Term text={config.label} /></figcaption>
    </figure>
  )
}

export function TriPlanarMiniView({ center, entry, corridorWaypointsRas, provider = schematicSlices }: {
  center: RasPoint3D
  entry: RasPoint3D | null
  corridorWaypointsRas?: RasPoint3D[]
  provider?: VolumeSliceProvider
}) {
  const corridorPoints = useMemo(() => {
    const waypoints = corridorWaypointsRas && corridorWaypointsRas.length > 2
      ? corridorWaypointsRas : entry ? [entry, center] : []
    return createCorridorCurve(waypoints)?.getSpacedPoints(16).map((point) => threeToRas(point.toArray())) ?? waypoints
  }, [center, entry, corridorWaypointsRas])
  return (
    <section className="tri-planar viewport-glass" aria-label="MNI152 三平面定位">
      {planes.map((config) => <MiniSlice key={config.id} {...{ config, center, corridorPoints, provider }} />)}
    </section>
  )
}
