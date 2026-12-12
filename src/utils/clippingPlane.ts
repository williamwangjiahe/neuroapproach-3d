import * as THREE from 'three'
import { createCorridorCurve } from '../components/viewport/surgicalGeometry'
import type { AnatomyLayerId, ClipPlaneMode, RasPoint3D } from '../types/neuro'
import { rasToThree } from './coordinates'

export interface ClipPlaneSpec {
  localPlane: THREE.Plane
  centerLocal: THREE.Vector3
  normalLocal: THREE.Vector3
  label: string
  keepSideLabel: string
  guideSize: number
}

const NEUROVASCULAR_LAYERS = new Set<AnatomyLayerId>(['arteries', 'veins', 'cranial_nerves'])
const DUAL_PASS_SHELL_LAYERS = new Set<AnatomyLayerId>([
  'skin',
  'skull',
  'cervical_spine',
  'dura',
  'cortex',
  'posterior_fossa',
  'deep',
])

const BACK_PASS_FACTORS: Partial<Record<AnatomyLayerId, number>> = {
  skin: 0.22,
  skull: 0.28,
  cervical_spine: 0.34,
  dura: 0.34,
  cortex: 0.36,
  posterior_fossa: 0.42,
  deep: 0.45,
}

export function isNeurovascularLayer(layer: AnatomyLayerId): boolean {
  return NEUROVASCULAR_LAYERS.has(layer)
}

export function isDualPassShellLayer(layer: AnatomyLayerId): boolean {
  return DUAL_PASS_SHELL_LAYERS.has(layer)
}

export function getBackPassOpacityFactor(layer: AnatomyLayerId): number {
  return BACK_PASS_FACTORS[layer] ?? 0.55
}

/**
 * Computes concentric back-to-front painter's orders for nested transparent shells:
 * back faces render outermost-to-innermost (rank 8..0 -> order 2..10),
 * front faces render innermost-to-outermost (rank 0..8 -> order 10..18).
 */
export function getTransparentRenderOrders(
  structureId: string,
  layer: AnatomyLayerId,
): { backOrder: number; frontOrder: number } {
  let rank = 0
  if (layer === 'skin') rank = 8
  else if (structureId === 'skull_vault') rank = 7
  else if (structureId === 'skull_base' || layer === 'cervical_spine') rank = 6
  else if (layer === 'dura') rank = 5
  else if (layer === 'cortex') rank = 4
  else if (layer === 'posterior_fossa') rank = 3
  else if (structureId === 'ventricles') rank = 2
  else if (layer === 'deep') rank = 1

  return {
    backOrder: 10 - rank,
    frontOrder: 10 + rank,
  }
}

function formatSignedMm(value: number): string {
  const rounded = Math.round(value)
  if (rounded > 0) return `+${rounded}`
  return `${rounded}`
}

export function computeLocalClipPlane({
  mode,
  position,
  flipped,
  entryRas,
  targetRas,
  corridorWaypointsRas,
}: {
  mode: Exclude<ClipPlaneMode, 'off'>
  position: number
  flipped: boolean
  entryRas: RasPoint3D
  targetRas: RasPoint3D
  corridorWaypointsRas?: RasPoint3D[]
}): ClipPlaneSpec {
  const t = Math.min(1, Math.max(0, Number.isFinite(position) ? position : 0.5))

  if (mode === 'axial') {
    const zMm = THREE.MathUtils.lerp(90, -85, t)
    const centerLocal = new THREE.Vector3(...rasToThree([0, -12, zMm]))
    const normalLocal = new THREE.Vector3(0, flipped ? 1 : -1, 0)
    return {
      localPlane: new THREE.Plane().setFromNormalAndCoplanarPoint(normalLocal, centerLocal),
      centerLocal,
      normalLocal,
      label: `轴位 Z ${formatSignedMm(zMm)} mm`,
      keepSideLabel: flipped ? '保留上方' : '保留下方',
      guideSize: 1.92,
    }
  }

  if (mode === 'coronal') {
    const yMm = THREE.MathUtils.lerp(85, -110, t)
    const centerLocal = new THREE.Vector3(...rasToThree([0, yMm, 4]))
    const normalLocal = new THREE.Vector3(0, 0, flipped ? 1 : -1)
    return {
      localPlane: new THREE.Plane().setFromNormalAndCoplanarPoint(normalLocal, centerLocal),
      centerLocal,
      normalLocal,
      label: `冠位 Y ${formatSignedMm(yMm)} mm`,
      keepSideLabel: flipped ? '保留前方' : '保留后方',
      guideSize: 1.92,
    }
  }

  if (mode === 'sagittal') {
    const xMm = THREE.MathUtils.lerp(80, -80, t)
    const centerLocal = new THREE.Vector3(...rasToThree([xMm, -12, 4]))
    const normalLocal = new THREE.Vector3(flipped ? -1 : 1, 0, 0)
    return {
      localPlane: new THREE.Plane().setFromNormalAndCoplanarPoint(normalLocal, centerLocal),
      centerLocal,
      normalLocal,
      label: `矢状位 X ${formatSignedMm(xMm)} mm`,
      keepSideLabel: flipped ? '保留右侧' : '保留左侧',
      guideSize: 1.92,
    }
  }

  const curve = corridorWaypointsRas ? createCorridorCurve(corridorWaypointsRas) : null
  const entryThree = new THREE.Vector3(...rasToThree(entryRas))
  const targetThree = new THREE.Vector3(...rasToThree(targetRas))
  const vec = targetThree.clone().sub(entryThree)
  const lenMm = Math.max(10, vec.length() * 100)
  const axis = vec.lengthSq() > 1e-6 ? vec.normalize() : new THREE.Vector3(0, 0, -1)
  const depthMm = curve ? curve.getLength() * 100 * t : THREE.MathUtils.lerp(-15, lenMm + 25, t)
  const centerLocal = curve ? curve.getPointAt(t) : entryThree.clone().addScaledVector(axis, depthMm * 0.01)
  const normalLocal = curve && curve.getLength() > 0 ? curve.getTangentAt(t) : axis
  if (flipped) normalLocal.negate()

  return {
    localPlane: new THREE.Plane().setFromNormalAndCoplanarPoint(normalLocal, centerLocal),
    centerLocal,
    normalLocal,
    label: `沿走廊 深度 ${Math.round(depthMm)} mm`,
    keepSideLabel: flipped ? '保留浅层' : '保留深部',
    guideSize: 1.48,
  }
}

export function applySpecimenMatrixToPlane(
  localPlane: THREE.Plane,
  specimenMatrixWorld: THREE.Matrix4,
  outWorldPlane: THREE.Plane,
): THREE.Plane {
  return outWorldPlane.copy(localPlane).applyMatrix4(specimenMatrixWorld)
}
