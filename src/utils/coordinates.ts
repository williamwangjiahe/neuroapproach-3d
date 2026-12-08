import type { RasPoint3D } from '../types/neuro'

type Point3D = [number, number, number]
type Point2D = [number, number]

export function rasToThree([x, y, z]: RasPoint3D): Point3D {
  return [-x * 0.01, z * 0.01, y * 0.01]
}

export function threeToRas([x, y, z]: Point3D): RasPoint3D {
  return [-x * 100, z * 100, y * 100]
}

export function distanceRasMm(a: RasPoint3D, b: RasPoint3D): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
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
