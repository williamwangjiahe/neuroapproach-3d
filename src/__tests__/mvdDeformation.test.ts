import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import {
  applyMvdDeformationToGeometry,
  computeMvdVertexOffset,
  getMvdPartIds,
  isMvdDeformablePart,
  MVD_PROFILES,
} from '../components/viewport/mvdDeformation'
import { rasToThree } from '../utils/coordinates'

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

    const hfsRight = computeMvdVertexOffset([18.5, -18.5, -37.2], 'arteries_posterior::right-aica', 'hfs', 'right')
    expect(hfsRight).not.toBeNull()
    expect(hfsRight![1]).toBeLessThan(-4.5)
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
})
