import { CatmullRomCurve3, Euler, MathUtils, Matrix4, Vector2, Vector3 } from 'three'
import type { RasPoint3D, ReachRegionPrimitive, SurgicalApproach } from '../../types/neuro'
import { distanceRasMm, rasToThree, threeToRas } from '../../utils/coordinates'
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

export function getActiveEntryRas(
  approach: SurgicalApproach,
  selectedIncisionVariantId: string | null = null,
  reflected = false,
): RasPoint3D {
  if (approach.id === 'endoscopic-endonasal') {
    // True nostril entry corridor point in MNI152 RAS+.
    return [0, 128, -90]
  }
  const variant = getIncisionVariant(approach, selectedIncisionVariantId)
  if (reflected && variant?.leftSideGeometry?.defaultEntryRas) {
    return variant.leftSideGeometry.defaultEntryRas
  }
  if (approach.id === 'trauma-hemispheric-flap') {
    return reflectRas(approach.defaultEntryRas, reflected)
  }
  const override = variant?.craniotomyOverride
  if (override && override.boneFlapRas.length >= 3) {
    const centroid = override.boneFlapRas.reduce<RasPoint3D>(
      (acc, pt) => [acc[0] + pt[0], acc[1] + pt[1], acc[2] + pt[2]],
      [0, 0, 0],
    )
    const n = override.boneFlapRas.length
    return reflectRas([centroid[0] / n, centroid[1] / n, centroid[2] / n], reflected)
  }
  return reflectRas(approach.defaultEntryRas, reflected)
}

export function getCorridorWaypointsRas(
  approach: SurgicalApproach,
  entryRas: RasPoint3D,
  targetRas: RasPoint3D,
  reflected = false,
): RasPoint3D[] {
  if (approach.id === 'supracerebellar-infratentorial') {
    // Follow the open gap above the cerebellar vermis/culmen and below the tentorium and straight sinus.
    if (Math.abs(entryRas[0]) <= 8) {
      const sideSign = reflected ? -1 : 1
      return [entryRas, [sideSign * 5, -90, -33], [sideSign * 6, -74, -9.5], [sideSign * 2, -55, -2.5], targetRas]
    }
    const sign = entryRas[0] > 0 ? 1 : -1
    return [entryRas, [sign * 20, -90, -33], [sign * 16, -72, -13], [sign * 8, -54, -4], targetRas]
  }
  if (approach.id === 'endoscopic-endonasal') {
    return [
      entryRas,
      reflectRas([0, 56, -48], reflected),
      targetRas,
    ]
  }
  return [entryRas, targetRas]
}

export function createCorridorCurve(waypointsRas: RasPoint3D[]): CatmullRomCurve3 | null {
  return waypointsRas.length > 2 ? new CatmullRomCurve3(waypointsRas.map(world), false, 'centripetal') : null
}

export function sampleCorridorPath(
  approach: SurgicalApproach,
  entryRas: RasPoint3D,
  targetRas: RasPoint3D,
  reflected: boolean,
  ratio: number,
) {
  const waypointsRas = getCorridorWaypointsRas(approach, entryRas, targetRas, reflected)
  const curve = createCorridorCurve(waypointsRas)
  const t = MathUtils.clamp(Number.isFinite(ratio) ? ratio : 0.5, 0, 1)
  if (curve) {
    return {
      waypointsRas,
      sampledPointsRas: curve.getSpacedPoints(16).map((point) => threeToRas(point.toArray())),
      positionRas: threeToRas(curve.getPointAt(t).toArray()),
      tangentRas: threeToRas(curve.getTangentAt(t).multiplyScalar(0.01).toArray()),
      lengthMm: curve.getLength() * 100,
    }
  }

  const delta = new Vector3(...targetRas).sub(new Vector3(...entryRas))
  const lengthMm = distanceRasMm(entryRas, targetRas)
  return {
    waypointsRas,
    sampledPointsRas: waypointsRas,
    positionRas: new Vector3(...entryRas).addScaledVector(delta, t).toArray(),
    tangentRas: delta.normalize().toArray(),
    lengthMm,
  }
}

export function getCorridorLengthMm(
  approach: SurgicalApproach,
  entryRas: RasPoint3D,
  targetRas: RasPoint3D,
  reflected = false,
): number {
  const waypoints = getCorridorWaypointsRas(approach, entryRas, targetRas, reflected)
  const curve = createCorridorCurve(waypoints)
  return curve ? curve.getLength() * 100 : distanceRasMm(entryRas, targetRas)
}

export function getSurgicalGeometry(approach: SurgicalApproach, reflected: boolean, selectedIncisionVariantId: string | null = null) {
  const entry = getActiveEntryRas(approach, selectedIncisionVariantId, reflected)
  const variant = getIncisionVariant(approach, selectedIncisionVariantId)
  const craniotomy = variant?.craniotomyOverride ?? approach.craniotomy
  const leftNative = reflected ? variant?.leftSideGeometry : undefined
  const toWorld = (point: RasPoint3D) => world(leftNative ? point : reflectRas(point, reflected))
  const flap = (leftNative?.boneFlapRas ?? craniotomy.boneFlapRas).map(toWorld)
  const drillingZone = (leftNative?.boneDrillingRas ?? craniotomy.boneDrillingRas ?? []).map(toWorld)
  return {
    entry,
    incision: (leftNative?.pointsRas ?? variant?.pointsRas ?? approach.incision.pointsRas).map(toWorld),
    secondaryIncision: variant?.secondaryPointsRas?.map((pt) => world(reflectRas(pt, reflected))) ?? [],
    flap,
    burrHoles: (leftNative?.burrHolesRas ?? craniotomy.burrHolesRas).map(toWorld),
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
