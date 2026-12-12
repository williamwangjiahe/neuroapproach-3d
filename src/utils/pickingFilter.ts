import * as THREE from 'three'
import type { BoneOpening } from '../components/viewport/surgicalGeometry'

export interface BoneCutawayHitData {
  opening: BoneOpening | null
  drillingOpening: BoneOpening | null
  worldToSpecimen: THREE.Matrix4
}

export function isPointInsideBoneOpening(specimenPoint: THREE.Vector3, opening: BoneOpening, maxDepth: number): boolean {
  const { origin, axisU, axisV, normal, vertices } = opening
  if (vertices.length < 3) return false
  const offset = specimenPoint.clone().sub(origin)
  if (Math.abs(offset.dot(normal)) >= maxDepth) return false

  const x = offset.dot(axisU)
  const y = offset.dot(axisV)
  let inside = false
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i]
    const b = vertices[(i + 1) % vertices.length]
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

export function isHitClippedOrCutaway(hit: { point: THREE.Vector3; object: THREE.Object3D }): boolean {
  const { point, object } = hit
  const clipPlane = object.userData.clipPlane
  if (clipPlane instanceof THREE.Plane && clipPlane.distanceToPoint(point) < 0) return true

  const cutaway = object.userData.boneCutaway as BoneCutawayHitData | null | undefined
  if (!cutaway) return false
  const { opening, drillingOpening, worldToSpecimen } = cutaway
  const specimenPoint = point.clone().applyMatrix4(worldToSpecimen)
  return Boolean(
    (opening && opening.vertices.length <= 48 && isPointInsideBoneOpening(specimenPoint, opening, 0.38))
    || (drillingOpening && drillingOpening.vertices.length <= 36 && isPointInsideBoneOpening(specimenPoint, drillingOpening, 0.20)),
  )
}
