// @vitest-environment node
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import {
  applySpecimenMatrixToPlane,
  computeLocalClipPlane,
  getBackPassOpacityFactor,
  isDualPassShellLayer,
  isNeurovascularLayer,
} from '../utils/clippingPlane'
import { rasToThree } from '../utils/coordinates'

describe('clippingPlane', () => {
  it('identifies neurovascular preservation and dual-pass shell layers accurately', () => {
    expect(isNeurovascularLayer('arteries')).toBe(true)
    expect(isNeurovascularLayer('veins')).toBe(true)
    expect(isNeurovascularLayer('cranial_nerves')).toBe(true)
    expect(isNeurovascularLayer('cortex')).toBe(false)
    expect(isNeurovascularLayer('skull')).toBe(false)

    expect(isDualPassShellLayer('skin')).toBe(true)
    expect(isDualPassShellLayer('skull')).toBe(true)
    expect(isDualPassShellLayer('dura')).toBe(true)
    expect(isDualPassShellLayer('cortex')).toBe(true)
    expect(isDualPassShellLayer('posterior_fossa')).toBe(true)
    expect(isDualPassShellLayer('arteries')).toBe(false)

    expect(getBackPassOpacityFactor('skin')).toBeLessThan(getBackPassOpacityFactor('cortex'))
  })

  it('computes axial, coronal, sagittal, and corridor clipping planes with proper flip polarity', () => {
    const entryRas: [number, number, number] = [55, 22, 18]
    const targetRas: [number, number, number] = [2, 18, -14]

    const axial = computeLocalClipPlane({ mode: 'axial', position: 0.5, flipped: false, entryRas, targetRas })
    expect(axial.label).toContain('轴位 Z')
    expect(axial.keepSideLabel).toBe('保留下方')
    expect(axial.localPlane.distanceToPoint(new THREE.Vector3(...rasToThree([0, 0, -50])))).toBeGreaterThan(0)
    expect(axial.localPlane.distanceToPoint(new THREE.Vector3(...rasToThree([0, 0, 70])))).toBeLessThan(0)

    const axialFlipped = computeLocalClipPlane({ mode: 'axial', position: 0.5, flipped: true, entryRas, targetRas })
    expect(axialFlipped.keepSideLabel).toBe('保留上方')
    expect(axialFlipped.localPlane.distanceToPoint(new THREE.Vector3(...rasToThree([0, 0, 70])))).toBeGreaterThan(0)

    const coronal = computeLocalClipPlane({ mode: 'coronal', position: 0.5, flipped: false, entryRas, targetRas })
    expect(coronal.keepSideLabel).toBe('保留后方')
    expect(coronal.localPlane.distanceToPoint(new THREE.Vector3(...rasToThree([0, -70, 0])))).toBeGreaterThan(0)

    const sagittal = computeLocalClipPlane({ mode: 'sagittal', position: 0.5, flipped: false, entryRas, targetRas })
    expect(sagittal.keepSideLabel).toBe('保留左侧')
    expect(sagittal.localPlane.distanceToPoint(new THREE.Vector3(...rasToThree([-40, 0, 0])))).toBeGreaterThan(0)

    const corridor = computeLocalClipPlane({ mode: 'corridor', position: 0.5, flipped: false, entryRas, targetRas })
    expect(corridor.label).toContain('沿走廊 深度')
    expect(corridor.keepSideLabel).toBe('保留深部')
    expect(corridor.localPlane.distanceToPoint(new THREE.Vector3(...rasToThree(targetRas)))).toBeGreaterThan(0)
    expect(corridor.localPlane.distanceToPoint(new THREE.Vector3(...rasToThree(entryRas)))).toBeLessThan(0)
  })

  it('transforms local clipping planes accurately through specimen matrixWorld rotation', () => {
    const spec = computeLocalClipPlane({
      mode: 'axial',
      position: 0.5,
      flipped: false,
      entryRas: [55, 22, 18],
      targetRas: [2, 18, -14],
    })
    const matrix = new THREE.Matrix4().makeRotationZ(Math.PI / 2)
    const worldPlane = new THREE.Plane()
    applySpecimenMatrixToPlane(spec.localPlane, matrix, worldPlane)

    const localKept = new THREE.Vector3(...rasToThree([0, 0, -40]))
    const worldKept = localKept.clone().applyMatrix4(matrix)
    expect(worldPlane.distanceToPoint(worldKept)).toBeGreaterThan(0)
  })
})
