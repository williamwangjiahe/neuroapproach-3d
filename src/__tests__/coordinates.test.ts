import { describe, expect, it } from 'vitest'
import { SURGICAL_APPROACHES } from '../data/approaches'
import type { PoseAdjust, RasPoint3D, SurgicalPose } from '../types/neuro'
import { computeSpecimenQuaternion, computeSurgeonCameraPose, MIN_CAMERA_STAND_OFF_MM, rotatePointByQuaternion } from '../utils/cameraCoordinates'
import {
  distanceRasMm, projectRasToAxial, projectRasToCoronal, projectRasToSagittal, rasToThree, threeToRas,
} from '../utils/coordinates'

const zeroAdjust: PoseAdjust = { turnDeg: 0, extensionDeg: 0, tiltDeg: 0 }
const neutralPose: SurgicalPose = {
  patientPosition: 'supine', positionLabel: { zh: '仰卧位', en: 'Supine' }, baseEulerDeg: [0, 0, 0],
  headTurnDeg: 0, headExtensionDeg: 0, headTiltDeg: 0, summary: '仰卧位',
}

function expectPoint(point: RasPoint3D, expected: RasPoint3D) {
  point.forEach((value, axis) => expect(value).toBeCloseTo(expected[axis], 10))
}

describe('MNI152 RAS+ coordinates', () => {
  it.each<RasPoint3D>([[0, 0, 0], [34, -17, 62], [-8.2, 74.1, -51.3]])(
    'round-trips %s, %s, %s through Three.js',
    (x, y, z) => {
      const ras: RasPoint3D = [x, y, z]
      threeToRas(rasToThree(ras)).forEach((value, axis) => expect(value).toBeCloseTo(ras[axis], 12))
    },
  )

  it('preserves handedness and maps patient right, anterior and superior to the requested axes', () => {
    const right = rasToThree([100, 0, 0]).map((value) => value + 0)
    const anterior = rasToThree([0, 100, 0]).map((value) => value + 0)
    const superior = rasToThree([0, 0, 100]).map((value) => value + 0)
    expect(right).toEqual([-1, 0, 0])
    expect(anterior).toEqual([0, 0, 1])
    expect(superior).toEqual([0, 1, 0])

    const cross = [
      right[1] * anterior[2] - right[2] * anterior[1],
      right[2] * anterior[0] - right[0] * anterior[2],
      right[0] * anterior[1] - right[1] * anterior[0],
    ]
    const determinant = cross.reduce((sum, value, axis) => sum + value * superior[axis], 0)
    expect(determinant).toBe(1)
  })

  it('projects millimeter coordinates onto the three anatomical planes', () => {
    expect(projectRasToAxial([8, -14, 30])).toEqual([8, -14])
    expect(projectRasToCoronal([8, -14, 30])).toEqual([8, 30])
    expect(projectRasToSagittal([8, -14, 30])).toEqual([-14, 30])
    expect(distanceRasMm([2, 5, -3], [5, 9, -3])).toBe(5)
  })
})

describe('specimen positioning', () => {
  it.each<{ position: SurgicalPose['patientPosition']; direction: RasPoint3D }>([
    { position: 'supine', direction: [0, 100, 0] },
    { position: 'lateral', direction: [100, 0, 0] },
    { position: 'prone', direction: [0, -100, 0] },
  ])('points $direction toward world +Y in $position', ({ position, direction }) => {
    const { surgicalPose } = SURGICAL_APPROACHES.find((approach) => approach.surgicalPose.patientPosition === position)!
    const quat = computeSpecimenQuaternion('surgical', {
      ...neutralPose, baseEulerDeg: surgicalPose.baseEulerDeg,
    }, zeroAdjust)
    expectPoint(rotatePointByQuaternion(rasToThree(direction), quat), [0, 1, 0])
  })

  it('keeps the vertex toward world -Z when supine, and flexes the semi-sitting head forward so the tentorium nears horizontal', () => {
    const supine = computeSpecimenQuaternion('surgical', { ...neutralPose, baseEulerDeg: [-90, 0, 0] }, zeroAdjust)
    expectPoint(rotatePointByQuaternion([0, 1, 0], supine), [0, 0, -1])
    const { surgicalPose } = SURGICAL_APPROACHES.find(({ id }) => id === 'supracerebellar-infratentorial')!
    const sitting = computeSpecimenQuaternion('surgical', surgicalPose, zeroAdjust)
    expectPoint(rotatePointByQuaternion([0, 1, 0], sitting), [0, Math.cos(Math.PI / 12), Math.sin(Math.PI / 12)])
  })

  it('applies adjustments in anatomical space before the table rotation', () => {
    const pose = { ...neutralPose, baseEulerDeg: [-90, 0, 0] as RasPoint3D, headTurnDeg: 30 }
    const quat = computeSpecimenQuaternion('surgical', pose, { ...zeroAdjust, turnDeg: 60 })
    expectPoint(rotatePointByQuaternion([0, 0, 1], quat), [1, 0, 0])
    const extended = computeSpecimenQuaternion('surgical', neutralPose, { ...zeroAdjust, extensionDeg: 30 })
    const tilted = computeSpecimenQuaternion('surgical', neutralPose, { ...zeroAdjust, tiltDeg: 30 })
    expectPoint(rotatePointByQuaternion([0, 0, 1], extended), [0, 0.5, Math.sqrt(3) / 2])
    expectPoint(rotatePointByQuaternion([0, 1, 0], tilted), [-0.5, Math.sqrt(3) / 2, 0])
    const combined = computeSpecimenQuaternion('surgical', pose, { turnDeg: 30, extensionDeg: 30, tiltDeg: 15 })
    expectPoint(rotatePointByQuaternion([0, 0, 1], combined), [0.75, Math.sqrt(3) / 4, -0.5])
    expect(computeSpecimenQuaternion('anatomical', pose, { ...zeroAdjust, turnDeg: 60 })).toEqual([0, 0, 0, 1])
  })

  it('mirrors the operative side and keeps park-bench partly prone', () => {
    const { surgicalPose } = SURGICAL_APPROACHES.find(({ id }) => id === 'far-lateral')!
    const right = computeSpecimenQuaternion('surgical', surgicalPose, zeroAdjust)
    const left = computeSpecimenQuaternion('surgical', surgicalPose, zeroAdjust, true)
    const rotatedRight = rotatePointByQuaternion([-1, 0.4, -0.3], right)
    expect(rotatedRight[1]).toBeGreaterThan(0)
    expect(rotatePointByQuaternion([0, 0, -1], right)[1]).toBeGreaterThan(0)
    expectPoint(rotatePointByQuaternion([1, 0.4, -0.3], left), [-rotatedRight[0], rotatedRight[1], rotatedRight[2]])
  })

  it('produces finite unit quaternions at all slider limits', () => {
    for (const { surgicalPose } of SURGICAL_APPROACHES) {
      for (const sign of [-1, 1]) {
        const quat = computeSpecimenQuaternion('surgical', surgicalPose, {
          turnDeg: 60 * sign, extensionDeg: 40 * sign, tiltDeg: 35 * sign,
        }, sign < 0)
        expect(quat.every(Number.isFinite)).toBe(true)
        expect(Math.hypot(...quat)).toBeCloseTo(1, 12)
      }
    }
  })
})

describe('surgeon camera', () => {
  it('rotates the corridor axis, target and camera up together in surgical mode', () => {
    const entry: RasPoint3D = [70, 30, 2]
    const lesion: RasPoint3D = [1, 19, -3]
    const orientation = computeSpecimenQuaternion('surgical', SURGICAL_APPROACHES[0].surgicalPose, zeroAdjust)
    const anatomical = computeSurgeonCameraPose(entry, lesion, [0, 0, 1], 0.4)
    const surgical = computeSurgeonCameraPose(entry, lesion, [0, 0, 1], 0.4, 0, orientation)
    expectPoint(surgical.positionThree, rotatePointByQuaternion(anatomical.positionThree, orientation))
    expectPoint(surgical.targetThree, rotatePointByQuaternion(anatomical.targetThree, orientation))
    expectPoint(surgical.upThree, rotatePointByQuaternion(anatomical.upThree, orientation))
    expect(surgical.depthMm).toBe(anatomical.depthMm)
  })
  it('starts outside the window and advances linearly up to 55 percent', () => {
    const entry: RasPoint3D = [70, 30, 2]
    const lesion: RasPoint3D = [1, 19, -3]
    const standoffs = [0, 0.15, 0.4, 0.7, 0.95, 1].map((ratio) => {
      const pose = computeSurgeonCameraPose(entry, lesion, [0, 0, 1], ratio)
      const distance = distanceRasMm(threeToRas(pose.positionThree), lesion)
      expect(pose.targetThree).toEqual(rasToThree(lesion))
      expect(pose.depthMm).toBeCloseTo(140 * 0.55 * ratio, 8)
      expect(pose.magnificationLabel).toMatch(/^\d+\.\d×$/)
      expect(distance).toBeGreaterThanOrEqual(MIN_CAMERA_STAND_OFF_MM)
      return distance
    })
    expect(standoffs[0]).toBeGreaterThan(distanceRasMm(entry, lesion))
    expect(standoffs[0]).toBeCloseTo(140)
    expect(standoffs.at(-1)).toBeCloseTo(standoffs[0] * 0.45)
  })

  it.each<RasPoint3D>([[0, 0, 1], [0, 0, -1], [0, 0, 0], [0.001, 0, 1]])(
    'normalizes a nondegenerate up vector at the vertex with input %s, %s, %s',
    (x, y, z) => {
      for (const ratio of [0, 0.5, 1]) {
        const pose = computeSurgeonCameraPose([0, -10, 96], [0, -10, 12], [x, y, z], ratio)
        const view = pose.targetThree.map((value, axis) => value - pose.positionThree[axis])
        expect([...pose.positionThree, ...pose.upThree, pose.depthMm].every(Number.isFinite)).toBe(true)
        expect(Math.hypot(...pose.upThree)).toBeCloseTo(1)
        expect(view.reduce((sum, value, axis) => sum + value * pose.upThree[axis], 0)).toBeCloseTo(0)
        expect(Math.hypot(...view) * 100).toBeGreaterThanOrEqual(MIN_CAMERA_STAND_OFF_MM)
      }
    },
  )

  it('handles a coincident entry and target and clears a supplied large lesion radius', () => {
    const center: RasPoint3D = [0, 0, 0]
    const pose = computeSurgeonCameraPose(center, center, [0, 1, 0], 3, 92)
    const standOff = distanceRasMm(threeToRas(pose.positionThree), center)
    expect(standOff).toBeCloseTo(96)
    expect(Math.hypot(...pose.upThree)).toBeCloseTo(1)
  })
})
