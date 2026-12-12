// @vitest-environment node
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { BoneOpening } from '../components/viewport/surgicalGeometry'
import { isHitClippedOrCutaway, isPointInsideBoneOpening, type BoneCutawayHitData } from '../utils/pickingFilter'

function openingAt(x: number): BoneOpening {
  return {
    origin: new THREE.Vector3(x, 0, 0),
    axisU: new THREE.Vector3(1, 0, 0),
    axisV: new THREE.Vector3(0, 1, 0),
    normal: new THREE.Vector3(0, 0, 1),
    vertices: [new THREE.Vector2(-1, -1), new THREE.Vector2(1, -1), new THREE.Vector2(1, 1), new THREE.Vector2(-1, 1)],
  }
}

describe('atlas picking filter', () => {
  it('drops hits on the clipped side of a world plane and keeps unclipped objects', () => {
    const plane = new THREE.Plane(new THREE.Vector3(1, 0, 0), -1)
    const object = new THREE.Object3D()
    object.userData.clipPlane = plane
    expect(isHitClippedOrCutaway({ object, point: new THREE.Vector3(0, 0, 0) })).toBe(true)
    expect(isHitClippedOrCutaway({ object, point: new THREE.Vector3(1, 0, 0) })).toBe(false)
    expect(isHitClippedOrCutaway({ object, point: new THREE.Vector3(2, 0, 0) })).toBe(false)

    const preserved = new THREE.Mesh()
    const point = new THREE.Vector3()
    expect([{ object, point }, { object: preserved, point }].filter((hit) => !isHitClippedOrCutaway(hit)))
      .toEqual([{ object: preserved, point }])
  })

  it('uses the shader parity test on concave polygons and a strict depth bound', () => {
    const opening = openingAt(0)
    opening.vertices.splice(2, 0, new THREE.Vector2(0, 0))
    expect(isPointInsideBoneOpening(new THREE.Vector3(-0.5, 0, -0.37), opening, 0.38)).toBe(true)
    expect(isPointInsideBoneOpening(new THREE.Vector3(-0.5, 0, 0.38), opening, 0.38)).toBe(false)
    expect(isPointInsideBoneOpening(new THREE.Vector3(0.5, 0, 0), opening, 0.38)).toBe(false)
  })

  it('picks through bone and drilling openings in a rotated, translated specimen', () => {
    const specimenToWorld = new THREE.Matrix4().makeRotationY(Math.PI / 3).setPosition(2, -3, 4)
    const cutaway: BoneCutawayHitData = {
      opening: openingAt(0),
      drillingOpening: openingAt(3),
      worldToSpecimen: specimenToWorld.clone().invert(),
    }
    const object = new THREE.Mesh()
    object.userData.boneCutaway = cutaway
    const worldPoint = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyMatrix4(specimenToWorld)
    expect(isHitClippedOrCutaway({ object, point: worldPoint(0, 0.35) })).toBe(true)
    expect(isHitClippedOrCutaway({ object, point: worldPoint(0, 0.39) })).toBe(false)
    expect(isHitClippedOrCutaway({ object, point: worldPoint(3, 0.19) })).toBe(true)
    expect(isHitClippedOrCutaway({ object, point: worldPoint(3, 0.21) })).toBe(false)
    expect(isHitClippedOrCutaway({ object, point: worldPoint(1.5, 0) })).toBe(false)

    object.userData.boneCutaway = null
    expect(isHitClippedOrCutaway({ object, point: worldPoint(0, 0.1) })).toBe(false)
  })
})
