import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import type { PoseAdjust, PositioningMode, RasPoint3D, SurgicalPose } from '../types/neuro'

type Point3D = [number, number, number]
type Point2D = [number, number]
type QuaternionTuple = [number, number, number, number]

export const MIN_CAMERA_STAND_OFF_MM = 28

export function rasToThree([x, y, z]: RasPoint3D): Point3D {
  return [-x * 0.01, z * 0.01, y * 0.01]
}

export function threeToRas([x, y, z]: Point3D): RasPoint3D {
  return [-x * 100, z * 100, y * 100]
}

export function computeSpecimenQuaternion(
  mode: PositioningMode, pose: SurgicalPose, adjust: PoseAdjust, reflected = false,
): QuaternionTuple {
  if (mode === 'anatomical') return [0, 0, 0, 1]

  const rad = MathUtils.degToRad
  const side = reflected ? -1 : 1
  const [pitch, yaw, roll] = pose.baseEulerDeg
  // Reflect asymmetric table positions as well so the operative side stays up.
  const base = new Quaternion().setFromEuler(new Euler(rad(pitch), rad(side * yaw), rad(side * roll)))
  // Intrinsic yaw, pitch and roll about superior, left-right and anterior axes.
  // Positive turn points the face toward patient left. Extension lifts the chin.
  const head = new Quaternion().setFromEuler(new Euler(
    -rad(pose.headExtensionDeg + adjust.extensionDeg),
    rad(side * (pose.headTurnDeg + adjust.turnDeg)),
    rad(side * (pose.headTiltDeg + adjust.tiltDeg)),
    'YXZ',
  ))
  return base.multiply(head).normalize().toArray()
}

export function rotatePointByQuaternion(pointThree: Point3D, quat: QuaternionTuple): Point3D {
  return new Vector3(...pointThree).applyQuaternion(new Quaternion(...quat)).toArray()
}

export function distanceRasMm(a: RasPoint3D, b: RasPoint3D): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

function dot(a: Point3D, b: Point3D): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function orthogonalUp(view: Point3D, preferredUp: Point3D): Point3D {
  const preferredLength = Math.hypot(...preferredUp)
  // Prefer superior as screen up, or anterior for a vertex view.
  const anatomicalUp: Point3D = Math.abs(view[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0]
  const up = preferredLength > 0 && Math.abs(dot(view, preferredUp) / preferredLength) < 0.999
    ? preferredUp
    : anatomicalUp
  const parallel = dot(view, up)
  const perpendicular: Point3D = [up[0] - parallel * view[0], up[1] - parallel * view[1], up[2] - parallel * view[2]]
  const length = Math.hypot(...perpendicular)
  return [perpendicular[0] / length, perpendicular[1] / length, perpendicular[2] / length]
}

export function computeSurgeonCameraPose(
  entryRas: RasPoint3D,
  targetRas: RasPoint3D,
  upRas: RasPoint3D,
  depthRatio: number,
  lesionRadiusMm = 0,
  specimenQuaternion?: QuaternionTuple,
): { positionThree: Point3D; targetThree: Point3D; upThree: Point3D; depthMm: number; magnificationLabel: string } {
  const corridorLength = distanceRasMm(entryRas, targetRas)
  const view: Point3D = corridorLength > 0
    ? [
        (targetRas[0] - entryRas[0]) / corridorLength,
        (targetRas[1] - entryRas[1]) / corridorLength,
        (targetRas[2] - entryRas[2]) / corridorLength,
      ]
    : [0, -1, 0]
  const minimumDistance = Math.max(MIN_CAMERA_STAND_OFF_MM, lesionRadiusMm + 4)
  const startDistance = Math.max(140, corridorLength + 22, minimumDistance + 22)
  const endDistance = Math.max(startDistance * 0.45, minimumDistance)
  const ratio = Number.isFinite(depthRatio) ? Math.min(1, Math.max(0, depthRatio)) : 0
  const depthMm = (startDistance - endDistance) * ratio
  const standOff = startDistance - depthMm
  const positionRas: RasPoint3D = [
    targetRas[0] - view[0] * standOff,
    targetRas[1] - view[1] * standOff,
    targetRas[2] - view[2] * standOff,
  ]
  const [upX, upY, upZ] = orthogonalUp(view, upRas)
  const positionThree = rasToThree(positionRas)
  const targetThree = rasToThree(targetRas)
  const upThree: Point3D = [-upX, upZ, upY]
  // Rigid rotation preserves the corridor direction, orthogonality and stand-off.
  const toWorld = (point: Point3D) => specimenQuaternion ? rotatePointByQuaternion(point, specimenQuaternion) : point

  return {
    positionThree: toWorld(positionThree),
    targetThree: toWorld(targetThree),
    upThree: toWorld(upThree),
    depthMm,
    magnificationLabel: `${(startDistance / standOff).toFixed(1)}×`,
  }
}

// Project onto raw RAS axes so view orientation and scale can be decided by the UI.
export function projectRasToAxial([x, y]: RasPoint3D): Point2D {
  return [x, y]
}

export function projectRasToCoronal([x, , z]: RasPoint3D): Point2D {
  return [x, z]
}

export function projectRasToSagittal([, y, z]: RasPoint3D): Point2D {
  return [y, z]
}
