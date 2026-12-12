import * as THREE from 'three'
import { structuresById } from '../components/labData'
import type { RasPoint3D, SelectionTarget } from '../types/neuro'

export interface AxisOffset {
  axis: 'lr' | 'ap' | 'si'
  directionLabel: string
  deltaMm: number
  signedMm: number
}

export interface RelativeSpatialDelta {
  distanceMm: number
  dxMm: number
  dyMm: number
  dzMm: number
  axes: AxisOffset[]
  summaryText: string
}

export interface CameraDepthDelta {
  deltaMm: number
  relation: 'nearer' | 'farther' | 'coplanar'
  label: string
}

const AXIS_THRESHOLD_MM = 0.5

export function computeRelativeSpatialDelta(
  refRas: RasPoint3D,
  targetRas: RasPoint3D,
): RelativeSpatialDelta {
  const dxMm = targetRas[0] - refRas[0]
  const dyMm = targetRas[1] - refRas[1]
  const dzMm = targetRas[2] - refRas[2]
  const distanceMm = Math.hypot(dxMm, dyMm, dzMm)

  const candidates: AxisOffset[] = []
  if (Math.abs(dzMm) >= AXIS_THRESHOLD_MM) {
    candidates.push({
      axis: 'si',
      directionLabel: dzMm > 0 ? '偏上' : '偏下',
      deltaMm: Math.abs(dzMm),
      signedMm: dzMm,
    })
  }
  if (Math.abs(dyMm) >= AXIS_THRESHOLD_MM) {
    candidates.push({
      axis: 'ap',
      directionLabel: dyMm > 0 ? '偏前' : '偏后',
      deltaMm: Math.abs(dyMm),
      signedMm: dyMm,
    })
  }
  if (Math.abs(dxMm) >= AXIS_THRESHOLD_MM) {
    const sameHemisphere = refRas[0] * targetRas[0] > 4
    const lrLabel = sameHemisphere
      ? (Math.abs(targetRas[0]) > Math.abs(refRas[0]) ? '偏外' : '偏内')
      : (dxMm > 0 ? '偏右' : '偏左')
    candidates.push({
      axis: 'lr',
      directionLabel: lrLabel,
      deltaMm: Math.abs(dxMm),
      signedMm: dxMm,
    })
  }

  candidates.sort((a, b) => b.deltaMm - a.deltaMm)
  const summaryText = candidates.length > 0
    ? `${candidates.slice(0, 2).map((item) => `${item.directionLabel} ${item.deltaMm.toFixed(1)}`).join(' · ')} mm`
    : '基本重合'

  return {
    distanceMm,
    dxMm,
    dyMm,
    dzMm,
    axes: candidates,
    summaryText,
  }
}

const scratchRef = new THREE.Vector3()
const scratchTarget = new THREE.Vector3()

export function computeCameraDepthDeltaMm(
  refWorld: THREE.Vector3,
  targetWorld: THREE.Vector3,
  cameraPos: THREE.Vector3,
  cameraForward: THREE.Vector3,
): CameraDepthDelta {
  const refDepthMm = scratchRef.subVectors(refWorld, cameraPos).dot(cameraForward) * 100
  const targetDepthMm = scratchTarget.subVectors(targetWorld, cameraPos).dot(cameraForward) * 100
  const deltaMm = targetDepthMm - refDepthMm

  if (deltaMm < -AXIS_THRESHOLD_MM) {
    return {
      deltaMm,
      relation: 'nearer',
      label: `更近镜头 ${Math.abs(deltaMm).toFixed(1)} mm`,
    }
  }
  if (deltaMm > AXIS_THRESHOLD_MM) {
    return {
      deltaMm,
      relation: 'farther',
      label: `更远镜头 ${deltaMm.toFixed(1)} mm`,
    }
  }
  return {
    deltaMm,
    relation: 'coplanar',
    label: '同景深',
  }
}

export function resolveSelectionTargetRas(
  target: SelectionTarget,
  partBounds: ReadonlyMap<string, { centroidRas: RasPoint3D }>,
): RasPoint3D | null {
  if (target.kind === 'part') {
    const bound = partBounds.get(target.partId)
    if (bound) return bound.centroidRas
  }
  return structuresById.get(target.structureId)?.centroidRas ?? null
}

export function resolveSelectionTargetRasStrict(
  target: SelectionTarget,
  partBounds: ReadonlyMap<string, { centroidRas: RasPoint3D }>,
): { ras: RasPoint3D | null; isPending: boolean } {
  if (target.kind === 'part') {
    const bound = partBounds.get(target.partId)
    return { ras: bound?.centroidRas ?? null, isPending: !bound }
  }
  return { ras: resolveSelectionTargetRas(target, partBounds), isPending: false }
}

export class CameraDepthBridge {
  private values = new Map<string, CameraDepthDelta>()
  private listeners = new Set<() => void>()

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit() {
    for (const listener of this.listeners) listener()
  }

  get(pairKey: string): CameraDepthDelta | undefined {
    return this.values.get(pairKey)
  }

  update(pairKey: string, delta: CameraDepthDelta) {
    const prev = this.values.get(pairKey)
    if (prev && prev.relation === delta.relation && prev.label === delta.label) return
    this.values.set(pairKey, delta)
    this.emit()
  }

  prune(validKeys: ReadonlySet<string>) {
    let changed = false
    for (const key of this.values.keys()) {
      if (!validKeys.has(key)) {
        this.values.delete(key)
        changed = true
      }
    }
    if (changed) this.emit()
  }
}
