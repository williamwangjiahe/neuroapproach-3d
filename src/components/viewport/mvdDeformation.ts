import * as THREE from 'three'
import type { BilingualText, RasPoint3D } from '../../types/neuro'
import { rasToThree, threeToRas } from '../../utils/coordinates'

export type MvdSubtype = 'tn' | 'hfs'
export type MvdSide = 'right' | 'left'

export interface MvdCulpritProfile {
  subtype: MvdSubtype
  conditionName: BilingualText
  culpritPartBase: string
  nervePartBase: string
  culpritLabel: BilingualText
  nerveLabel: BilingualText
  primaryVesselsSummary: string
  rezRightRas: RasPoint3D
  vesselAnchorRightRas: RasPoint3D
  vesselShiftRightMm: RasPoint3D
  vesselSigmaMm: number
  nerveShiftRightMm: RasPoint3D
  nerveSigmaMm: number
  contactCueRas: RasPoint3D
  bannerLabel: BilingualText
}

export const MVD_PROFILES: Record<MvdSubtype, MvdCulpritProfile> = {
  tn: {
    subtype: 'tn',
    conditionName: { zh: '三叉神经痛', en: 'Trigeminal neuralgia' },
    culpritPartBase: 'sca',
    nervePartBase: 'cn-v-root-and-meckel-cave',
    culpritLabel: { zh: '小脑上动脉 SCA 责任血管袢', en: 'Superior cerebellar artery culprit loop' },
    nerveLabel: { zh: '三叉神经 V 根入脑桥区', en: 'Trigeminal V root entry zone' },
    primaryVesselsSummary: '三叉神经痛最常见责任血管为小脑上动脉约占 75% 至 85%，次要包括小脑前下动脉、基底动脉及岩上静脉。',
    rezRightRas: [18.1, -20.3, -29.0],
    vesselAnchorRightRas: [17.8, -17.5, -18.8],
    vesselShiftRightMm: [0.3, -2.0, -9.2],
    vesselSigmaMm: 11.5,
    nerveShiftRightMm: [0.2, -0.7, -1.2],
    nerveSigmaMm: 4.5,
    contactCueRas: [18.8, -19.5, -28.0],
    bannerLabel: { zh: 'SCA 压迫 V 根 REZ', en: 'SCA compressing CN V REZ' },
  },
  hfs: {
    subtype: 'hfs',
    conditionName: { zh: '面肌痉挛', en: 'Hemifacial spasm' },
    culpritPartBase: 'aica',
    nervePartBase: 'cn-vii-facial',
    culpritLabel: { zh: '小脑前下动脉 AICA 责任血管袢', en: 'Anterior inferior cerebellar artery culprit loop' },
    nerveLabel: { zh: '面神经 VII 根出脑干区', en: 'Facial VII root exit zone' },
    primaryVesselsSummary: '原发性面肌痉挛常见责任血管为小脑前下动脉约 40% 至 60%、小脑后下动脉约 30% 至 40% 及迂曲椎动脉，可单支或联合压迫出脑干区。',
    rezRightRas: [19.1, -24.4, -38.0],
    vesselAnchorRightRas: [18.5, -17.0, -38.8],
    vesselShiftRightMm: [0.6, -7.0, 1.0],
    vesselSigmaMm: 10.5,
    nerveShiftRightMm: [0.2, -1.1, 0.4],
    nerveSigmaMm: 4.2,
    contactCueRas: [19.6, -24.0, -38.0],
    bannerLabel: { zh: 'AICA 压迫 VII 根 REZ', en: 'AICA compressing CN VII REZ' },
  },
}

function mirrorPoint([x, y, z]: RasPoint3D, side: MvdSide): RasPoint3D {
  return side === 'left' ? [-x, y, z] : [x, y, z]
}

function gaussianWeight(point: RasPoint3D, anchor: RasPoint3D, sigma: number): number {
  const dx = point[0] - anchor[0]
  const dy = point[1] - anchor[1]
  const dz = point[2] - anchor[2]
  const distSq = dx * dx + dy * dy + dz * dz
  if (distSq > (sigma * 3.2) ** 2) return 0
  return Math.exp(-distSq / (2 * sigma * sigma))
}

export function getActiveMvdProfile(subtype: MvdSubtype): MvdCulpritProfile {
  return MVD_PROFILES[subtype]
}

export function getMvdPartIds(subtype: MvdSubtype, side: MvdSide): {
  culpritPartId: string
  nervePartId: string
} {
  const prefix = side === 'left' ? 'left-' : 'right-'
  if (subtype === 'tn') {
    return {
      culpritPartId: `arteries_posterior::${prefix}sca`,
      nervePartId: `cn5_trigeminal::${prefix}cn-v-root-and-meckel-cave`,
    }
  }
  return {
    culpritPartId: `arteries_posterior::${prefix}aica`,
    nervePartId: `cn7_8_cpa::${prefix}cn-vii-facial`,
  }
}

export function isMvdDeformablePart(partId: string | undefined): boolean {
  if (!partId) return false
  return (
    partId === 'arteries_posterior::right-sca'
    || partId === 'arteries_posterior::left-sca'
    || partId === 'cn5_trigeminal::right-cn-v-root-and-meckel-cave'
    || partId === 'cn5_trigeminal::left-cn-v-root-and-meckel-cave'
    || partId === 'arteries_posterior::right-aica'
    || partId === 'arteries_posterior::left-aica'
    || partId === 'cn7_8_cpa::right-cn-vii-facial'
    || partId === 'cn7_8_cpa::left-cn-vii-facial'
  )
}

export function computeMvdVertexOffset(
  rasPoint: RasPoint3D,
  partId: string,
  subtype: MvdSubtype,
  side: MvdSide,
): RasPoint3D | null {
  const profile = MVD_PROFILES[subtype]
  const { culpritPartId, nervePartId } = getMvdPartIds(subtype, side)

  if (partId === culpritPartId) {
    const anchor = mirrorPoint(profile.vesselAnchorRightRas, side)
    const weight = gaussianWeight(rasPoint, anchor, profile.vesselSigmaMm)
    if (weight <= 1e-4) return null
    const shift = mirrorPoint(profile.vesselShiftRightMm, side)
    return [shift[0] * weight, shift[1] * weight, shift[2] * weight]
  }

  if (partId === nervePartId) {
    const anchor = mirrorPoint(profile.rezRightRas, side)
    const weight = gaussianWeight(rasPoint, anchor, profile.nerveSigmaMm)
    if (weight <= 1e-4) return null
    const shift = mirrorPoint(profile.nerveShiftRightMm, side)
    return [shift[0] * weight, shift[1] * weight, shift[2] * weight]
  }

  return null
}

const scratchVertex = new THREE.Vector3()
const scratchInverse = new THREE.Matrix4()

function ensureMutableFloat32Attribute(geometry: THREE.BufferGeometry, name: 'position' | 'normal') {
  const attr = geometry.getAttribute(name)
  if (!attr) return undefined
  if (attr instanceof THREE.BufferAttribute && !attr.normalized && attr.array instanceof Float32Array) {
    return attr
  }

  const fresh = new THREE.BufferAttribute(new Float32Array(attr.count * 3), 3)
  for (let i = 0; i < attr.count; i++) {
    fresh.setXYZ(i, attr.getX(i), attr.getY(i), attr.getZ(i))
  }
  geometry.setAttribute(name, fresh)
  return fresh
}

export function applyMvdDeformationToGeometry(
  geometry: THREE.BufferGeometry,
  matrixWorld: THREE.Matrix4,
  partId: string,
  active: { subtype: MvdSubtype; side: MvdSide } | null,
  blendWeight: number,
): boolean {
  if (!isMvdDeformablePart(partId)) return false
  const position = ensureMutableFloat32Attribute(geometry, 'position')
  if (!position) return false
  const normal = ensureMutableFloat32Attribute(geometry, 'normal')

  let restPosition = geometry.userData.mvdRestPosition as Float32Array | undefined
  if (!restPosition || restPosition.length !== position.array.length) {
    restPosition = new Float32Array(position.array as ArrayLike<number>)
    geometry.userData.mvdRestPosition = restPosition
    geometry.userData.mvdRestNormal = normal ? new Float32Array(normal.array) : undefined
    geometry.userData.mvdLastKey = ''
    geometry.userData.mvdWasDeformed = false
  }

  const effectiveWeight = active ? THREE.MathUtils.clamp(blendWeight, 0, 1) : 0
  const stateKey = active && effectiveWeight > 1e-3
    ? `${active.subtype}:${active.side}:${effectiveWeight.toFixed(3)}`
    : 'rest'
  if (geometry.userData.mvdLastKey === stateKey) return false

  const targetArray = position.array as Float32Array
  const restore = () => {
    targetArray.set(restPosition)
    position.needsUpdate = true
    const restNormal = geometry.userData.mvdRestNormal as Float32Array | undefined
    if (restNormal && normal && restNormal.length === normal.array.length) {
      const normalArray = normal.array as Float32Array
      normalArray.set(restNormal)
      normal.needsUpdate = true
    } else {
      geometry.computeVertexNormals()
    }
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    geometry.userData.mvdWasDeformed = false
  }
  geometry.userData.mvdLastKey = stateKey
  if (stateKey === 'rest' || !active) {
    restore()
    return true
  }

  const { culpritPartId, nervePartId } = getMvdPartIds(active.subtype, active.side)
  if (partId !== culpritPartId && partId !== nervePartId) {
    if (!geometry.userData.mvdWasDeformed) return false
    restore()
    return true
  }

  scratchInverse.copy(matrixWorld).invert()
  let modified = false
  for (let i = 0; i < position.count; i++) {
    const baseIndex = i * 3
    scratchVertex.set(restPosition[baseIndex], restPosition[baseIndex + 1], restPosition[baseIndex + 2])
    scratchVertex.applyMatrix4(matrixWorld)
    const ras = threeToRas([scratchVertex.x, scratchVertex.y, scratchVertex.z])
    const offset = computeMvdVertexOffset(ras, partId, active.subtype, active.side)
    if (!offset) {
      targetArray[baseIndex] = restPosition[baseIndex]
      targetArray[baseIndex + 1] = restPosition[baseIndex + 1]
      targetArray[baseIndex + 2] = restPosition[baseIndex + 2]
      continue
    }
    modified = true
    const deformedRas: RasPoint3D = [
      ras[0] + offset[0] * effectiveWeight,
      ras[1] + offset[1] * effectiveWeight,
      ras[2] + offset[2] * effectiveWeight,
    ]
    const [tx, ty, tz] = rasToThree(deformedRas)
    scratchVertex.set(tx, ty, tz).applyMatrix4(scratchInverse)
    targetArray[baseIndex] = scratchVertex.x
    targetArray[baseIndex + 1] = scratchVertex.y
    targetArray[baseIndex + 2] = scratchVertex.z
  }

  if (modified) {
    position.needsUpdate = true
    geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    geometry.userData.mvdWasDeformed = true
  } else if (geometry.userData.mvdWasDeformed) {
    restore()
    return true
  }
  return modified
}
