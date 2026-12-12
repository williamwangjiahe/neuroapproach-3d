// @vitest-environment node
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { sampleCorridorPath } from '../components/viewport/surgicalGeometry'
import { SURGICAL_APPROACHES } from '../data/approaches'
import type { RasPoint3D } from '../types/neuro'
import {
  applySpecimenMatrixToPlane,
  computeLocalClipPlane,
  getBackPassOpacityFactor,
  getTransparentRenderOrders,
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
    expect(isDualPassShellLayer('cervical_spine')).toBe(true)
    expect(isDualPassShellLayer('dura')).toBe(true)
    expect(isDualPassShellLayer('cortex')).toBe(true)
    expect(isDualPassShellLayer('posterior_fossa')).toBe(true)
    expect(isDualPassShellLayer('deep')).toBe(true)
    expect(isDualPassShellLayer('arteries')).toBe(false)

    expect(getBackPassOpacityFactor('skin')).toBeLessThan(getBackPassOpacityFactor('cortex'))
    expect(getBackPassOpacityFactor('cortex')).toBeLessThan(getBackPassOpacityFactor('deep'))
  })

  it('orders nested transparent shells strictly back-to-front without inversion', () => {
    const skin = getTransparentRenderOrders('skin_head_neck', 'skin')
    const vault = getTransparentRenderOrders('skull_vault', 'skull')
    const base = getTransparentRenderOrders('skull_base', 'skull')
    const dura = getTransparentRenderOrders('dura_falx_tentorium', 'dura')
    const cortex = getTransparentRenderOrders('cortex_right', 'cortex')
    const pf = getTransparentRenderOrders('brainstem', 'posterior_fossa')
    const vent = getTransparentRenderOrders('ventricles', 'deep')
    const deep = getTransparentRenderOrders('basal_ganglia_right', 'deep')
    const art = getTransparentRenderOrders('arteries_willis_anterior', 'arteries')

    expect(skin.backOrder).toBeLessThan(vault.backOrder)
    expect(vault.backOrder).toBeLessThan(base.backOrder)
    expect(base.backOrder).toBeLessThan(dura.backOrder)
    expect(dura.backOrder).toBeLessThan(cortex.backOrder)
    expect(cortex.backOrder).toBeLessThan(pf.backOrder)
    expect(pf.backOrder).toBeLessThan(vent.backOrder)
    expect(vent.backOrder).toBeLessThan(deep.backOrder)
    expect(deep.backOrder).toBeLessThan(art.frontOrder)
    expect(art.frontOrder).toBeLessThan(deep.frontOrder)
    expect(deep.frontOrder).toBeLessThan(vent.frontOrder)
    expect(vent.frontOrder).toBeLessThan(pf.frontOrder)
    expect(pf.frontOrder).toBeLessThan(cortex.frontOrder)
    expect(cortex.frontOrder).toBeLessThan(dura.frontOrder)
    expect(dura.frontOrder).toBeLessThan(base.frontOrder)
    expect(base.frontOrder).toBeLessThan(vault.frontOrder)
    expect(vault.frontOrder).toBeLessThan(skin.frontOrder)
    expect(skin.frontOrder).toBeLessThan(19)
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

  it('follows the curved corridor at the same arc-length ratio as the depth ring', () => {
    const approach = SURGICAL_APPROACHES.find(({ id }) => id === 'supracerebellar-infratentorial')!
    const entryRas = approach.defaultEntryRas
    const targetRas: RasPoint3D = [0, -31, 3]
    const position = 0.4
    const path = sampleCorridorPath(approach, entryRas, targetRas, false, position)
    const options = { mode: 'corridor', position, entryRas, targetRas } as const
    const curved = computeLocalClipPlane({ ...options, flipped: false, corridorWaypointsRas: path.waypointsRas })
    const flipped = computeLocalClipPlane({ ...options, flipped: true, corridorWaypointsRas: path.waypointsRas })
    const straight = computeLocalClipPlane({ ...options, flipped: false })
    expect(curved.centerLocal.distanceTo(new THREE.Vector3(...rasToThree(path.positionRas)))).toBeLessThan(1e-10)
    expect(curved.normalLocal.dot(new THREE.Vector3(...rasToThree(path.tangentRas)).normalize())).toBeCloseTo(1)
    expect(curved.centerLocal.distanceTo(straight.centerLocal)).toBeGreaterThan(0.01)
    expect(curved.label).toContain(`${Math.round(position * path.lengthMm)} mm`)
    expect(flipped.centerLocal).toEqual(curved.centerLocal)
    expect(flipped.normalLocal.dot(curved.normalLocal)).toBeCloseTo(-1)
    expect(curved.localPlane.distanceToPoint(curved.centerLocal)).toBeCloseTo(0)
  })
})
