import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import {
  applyMvdDeformationToGeometry,
  computeMvdVertexOffset,
  getMvdPartIds,
  isMvdDeformablePart,
  MVD_PROFILES,
  type MvdSide,
  type MvdSubtype,
} from '../components/viewport/mvdDeformation'
import type { RasPoint3D } from '../types/neuro'
import { rasToThree, threeToRas } from '../utils/coordinates'

function quantizedCulprit(subtype: MvdSubtype, side: MvdSide) {
  const { vesselAnchorRightRas: [x, y, z] } = MVD_PROFILES[subtype]
  const rx = side === 'right' ? x : -x
  const triangle: RasPoint3D[] = [[rx, y, z], [rx + 2, y, z], [rx, y + 1, z + 2]]
  const quantized = triangle.flatMap((point) => [...rasToThree(point).map((value) => Math.round(value * 32767)), 1234])
  const geometry = new THREE.BufferGeometry()
  const position = new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int16Array(quantized), 4), 3, 0, true)
  const normal = new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int16Array([
    1234, 0, 32767, 0, 1234, 0, 32767, 0, 1234, 0, 32767, 0,
  ]), 4), 3, 1, true)
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normal)
  const restPosition = new Float32Array(triangle.flatMap((_, i) => [position.getX(i), position.getY(i), position.getZ(i)]))
  const restNormal = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0])
  const restGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(restPosition, 3))
  restGeometry.computeBoundingBox()
  restGeometry.computeBoundingSphere()
  return { geometry, restPosition, restNormal, restGeometry, partId: getMvdPartIds(subtype, side).culpritPartId }
}

describe('MVD pathological neurovascular compression deformation', () => {
  it('routes TN to ipsilateral SCA -> CN V REZ and HFS to ipsilateral AICA -> CN VII REZ', () => {
    expect(getMvdPartIds('tn', 'right')).toEqual({
      culpritPartId: 'arteries_posterior::right-sca',
      nervePartId: 'cn5_trigeminal::right-cn-v-root-and-meckel-cave',
    })
    expect(getMvdPartIds('hfs', 'left')).toEqual({
      culpritPartId: 'arteries_posterior::left-aica',
      nervePartId: 'cn7_8_cpa::left-cn-vii-facial',
    })
    expect(isMvdDeformablePart('arteries_posterior::right-sca')).toBe(true)
    expect(isMvdDeformablePart('arteries_willis_anterior::right-acoma')).toBe(false)

    // Bilingual profile labels obey parentheses-free convention
    for (const profile of Object.values(MVD_PROFILES)) {
      expect(profile.conditionName.zh + profile.conditionName.en).not.toMatch(/[()（）]/u)
      expect(profile.culpritLabel.zh + profile.culpritLabel.en).not.toMatch(/[()（）]/u)
      expect(profile.bannerLabel.zh + profile.bannerLabel.en).not.toMatch(/[()（）]/u)
    }
  })

  it('deflects SCA inferiorly in TN and AICA posteriorly in HFS, mirrored cleanly across sides', () => {
    const tnRight = computeMvdVertexOffset([17.8, -17.5, -18.8], 'arteries_posterior::right-sca', 'tn', 'right')
    const tnLeft = computeMvdVertexOffset([-17.8, -17.5, -18.8], 'arteries_posterior::left-sca', 'tn', 'left')
    expect(tnRight).not.toBeNull()
    expect(tnLeft).not.toBeNull()
    expect(tnRight![2]).toBeLessThan(-8)
    expect(tnLeft![0]).toBeCloseTo(-tnRight![0], 5)
    expect(tnLeft![2]).toBeCloseTo(tnRight![2], 5)
    expect(computeMvdVertexOffset([17.8, -17.5, -18.8], 'arteries_posterior::right-sca', 'tn', 'left')).toBeNull()

    const hfsRight = computeMvdVertexOffset([18.5, -17, -38.8], 'arteries_posterior::right-aica', 'hfs', 'right')
    expect(hfsRight).toEqual([0.6, -7, 1])
    expect(computeMvdVertexOffset([60, -70, -40], 'arteries_posterior::right-aica', 'hfs', 'right')).toBeNull()
  })

  it('deforms BufferGeometry smoothly from rest coordinates and restores exact rest geometry on reset', () => {
    const geom = new THREE.BufferGeometry()
    const pts = [
      ...rasToThree([17.8, -17.5, -18.8]),
      ...rasToThree([19.0, -17.5, -18.5]),
      ...rasToThree([27.0, -45.0, -13.5]),
    ]
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3))
    geom.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3))
    const identity = new THREE.Matrix4()

    const changed = applyMvdDeformationToGeometry(geom, identity, 'arteries_posterior::right-sca', { subtype: 'tn', side: 'right' }, 1)
    expect(changed).toBe(true)
    const deformedPos = Array.from(geom.getAttribute('position').array)
    // Y in Three.js corresponds to +S*0.01 -> negative S shift decreases Y
    expect(deformedPos[1]).toBeLessThan(pts[1] - 0.08)

    const restored = applyMvdDeformationToGeometry(geom, identity, 'arteries_posterior::right-sca', null, 0)
    expect(restored).toBe(true)
    const restoredPos = Array.from(geom.getAttribute('position').array)
    restoredPos.forEach((value, index) => {
      expect(value).toBeCloseTo(pts[index], 6)
    })
  })

  it.each([
    ['tn', 'right'], ['tn', 'left'], ['hfs', 'right'], ['hfs', 'left'],
  ] as const)('decodes normalized stride-four %s %s attributes before deforming', (subtype, side) => {
    const { geometry, restPosition, restGeometry, partId } = quantizedCulprit(subtype, side)
    expect(applyMvdDeformationToGeometry(geometry, new THREE.Matrix4(), partId, { subtype, side }, 1)).toBe(true)
    const position = geometry.getAttribute('position')
    const normal = geometry.getAttribute('normal')
    for (const attribute of [position, normal]) {
      expect(attribute).toBeInstanceOf(THREE.BufferAttribute)
      expect(attribute.array).toBeInstanceOf(Float32Array)
      expect(attribute.normalized).toBe(false)
      expect(attribute.array).toHaveLength(9)
    }
    const restRas = threeToRas([restPosition[0], restPosition[1], restPosition[2]])
    const deformedRas = threeToRas([position.getX(0), position.getY(0), position.getZ(0)])
    const [dx, dy, dz] = MVD_PROFILES[subtype].vesselShiftRightMm
    expect(deformedRas[0] - restRas[0]).toBeCloseTo(side === 'right' ? dx : -dx, 3)
    expect(deformedRas[1] - restRas[1]).toBeCloseTo(dy, 3)
    expect(deformedRas[2] - restRas[2]).toBeCloseTo(dz, 3)
    expect(geometry.userData.mvdWasDeformed).toBe(true)
    expect(geometry.boundingBox).not.toEqual(restGeometry.boundingBox)
    expect(geometry.boundingSphere).not.toEqual(restGeometry.boundingSphere)
  })

  it.each([
    ['hfs', 'right'], ['tn', 'left'],
  ] as const)('restores the original SCA when switching directly to %s %s', (subtype, side) => {
    const { geometry, restPosition, restNormal, restGeometry, partId } = quantizedCulprit('tn', 'right')
    const matrix = new THREE.Matrix4()
    expect(applyMvdDeformationToGeometry(geometry, matrix, partId, { subtype: 'tn', side: 'right' }, 1)).toBe(true)
    expect(applyMvdDeformationToGeometry(geometry, matrix, partId, { subtype, side }, 1)).toBe(true)
    expect(geometry.getAttribute('position').array).toEqual(restPosition)
    expect(geometry.getAttribute('normal').array).toEqual(restNormal)
    expect(geometry.boundingBox).toEqual(restGeometry.boundingBox)
    expect(geometry.boundingSphere).toEqual(restGeometry.boundingSphere)
    expect(geometry.userData.mvdWasDeformed).toBe(false)
    expect(applyMvdDeformationToGeometry(geometry, matrix, partId, { subtype, side }, 1)).toBe(false)
  })
})
