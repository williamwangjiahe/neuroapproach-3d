import { Euler, MathUtils, Matrix4, Vector2, Vector3 } from 'three'
import type { RasPoint3D, ReachRegionPrimitive, SurgicalApproach } from '../../types/neuro'
import { rasToThree } from '../../utils/coordinates'
import { getIncisionVariant, reflectRas } from '../labData'

export function world(point: RasPoint3D) {
  return new Vector3(...rasToThree(point))
}

export interface BoneOpening {
  origin: Vector3
  axisU: Vector3
  axisV: Vector3
  normal: Vector3
  vertices: Vector2[]
}

export function getBoneOpening(flap: Vector3[]): BoneOpening | null {
  if (flap.length < 3) return null
  const origin = flap.reduce((sum, point) => sum.add(point), new Vector3()).divideScalar(flap.length)
  const normal = flap.reduce((sum, point, index) => sum.add(
    point.clone().sub(origin).cross(flap[(index + 1) % flap.length].clone().sub(origin)),
  ), new Vector3()).normalize()
  if (!normal.lengthSq()) return null
  if (normal.dot(origin.clone().sub(new Vector3(0, 0, -0.2))) < 0) normal.negate()
  const axisU = flap[1].clone().sub(flap[0]).projectOnPlane(normal).normalize()
  const axisV = normal.clone().cross(axisU)
  const vertices = flap.map((point) => {
    const local = point.clone().sub(origin)
    return new Vector2(local.dot(axisU), local.dot(axisV))
  })
  return { origin, axisU, axisV, normal, vertices }
}

export function getSurgicalGeometry(approach: SurgicalApproach, reflected: boolean, selectedIncisionVariantId: string | null = null) {
  const mirrored = (point: RasPoint3D) => world(reflectRas(point, reflected))
  const variant = getIncisionVariant(approach, selectedIncisionVariantId)
  const craniotomy = variant?.craniotomyOverride ?? approach.craniotomy
  const flap = craniotomy.boneFlapRas.map(mirrored)
  const drillingZone = craniotomy.boneDrillingRas?.map(mirrored) ?? []
  return {
    incision: (variant?.pointsRas ?? approach.incision.pointsRas).map(mirrored),
    secondaryIncision: variant?.secondaryPointsRas?.map(mirrored) ?? [],
    flap,
    burrHoles: craniotomy.burrHolesRas.map(mirrored),
    opening: getBoneOpening(flap),
    drillingZone,
    drillingLabel: craniotomy.boneDrillingLabel ?? null,
    drillingOpening: getBoneOpening(drillingZone),
  }
}

export function getReachRegionMatrix({ centerRas, radiiRasMm, rotationDeg = [0, 0, 0] }: ReachRegionPrimitive, reflected: boolean) {
  const [r, a, s] = radiiRasMm
  const [rx, ay, sz] = rotationDeg.map(MathUtils.degToRad)
  // Rotate local axes in R → A → S order, then reflect and convert RAS millimeters to scene units.
  const rotation = new Euler(rx, ay, sz, 'ZYX')
  const axis = (x: number, y: number, z: number) => world(reflectRas(new Vector3(x, y, z).applyEuler(rotation).toArray(), reflected))
  return new Matrix4().makeBasis(axis(r, 0, 0), axis(0, a, 0), axis(0, 0, s))
    .setPosition(world(reflectRas(centerRas, reflected)))
}
