import * as THREE from 'three'
import type { AnatomyLayerId } from '../../types/neuro'

export interface SharedDepthCueUniforms {
  uDepthEnabled: { value: number }
  uDepthNear: { value: number }
  uDepthFar: { value: number }
}

export interface LayerDepthCueProfile {
  rimStrength: number
  depthFade: number
  rimColor: string
  xrayCenterScale: number
  xrayEdgeScale: number
}

const DEFAULT_PROFILE: LayerDepthCueProfile = {
  rimStrength: 0.24,
  depthFade: 0.42,
  rimColor: '#E6DEC8',
  xrayCenterScale: 0.62,
  xrayEdgeScale: 1.15,
}

const LAYER_PROFILES: Record<AnatomyLayerId, LayerDepthCueProfile> = {
  arteries: { rimStrength: 0.42, depthFade: 0.48, rimColor: '#F5E6D3', xrayCenterScale: 1.0, xrayEdgeScale: 1.0 },
  veins: { rimStrength: 0.42, depthFade: 0.48, rimColor: '#F5E6D3', xrayCenterScale: 1.0, xrayEdgeScale: 1.0 },
  cranial_nerves: { rimStrength: 0.46, depthFade: 0.46, rimColor: '#FFF4D6', xrayCenterScale: 1.0, xrayEdgeScale: 1.0 },
  deep: { rimStrength: 0.24, depthFade: 0.42, rimColor: '#E6DEC8', xrayCenterScale: 0.62, xrayEdgeScale: 1.15 },
  posterior_fossa: { rimStrength: 0.24, depthFade: 0.42, rimColor: '#E6DEC8', xrayCenterScale: 0.72, xrayEdgeScale: 1.10 },
  cortex: { rimStrength: 0.20, depthFade: 0.36, rimColor: '#E2D9C8', xrayCenterScale: 0.48, xrayEdgeScale: 1.18 },
  dura: { rimStrength: 0.16, depthFade: 0.28, rimColor: '#D4C5AE', xrayCenterScale: 0.38, xrayEdgeScale: 1.22 },
  skull: { rimStrength: 0.16, depthFade: 0.28, rimColor: '#D4C5AE', xrayCenterScale: 0.32, xrayEdgeScale: 1.26 },
  cervical_spine: { rimStrength: 0.16, depthFade: 0.28, rimColor: '#D4C5AE', xrayCenterScale: 0.72, xrayEdgeScale: 1.08 },
  skin: { rimStrength: 0.10, depthFade: 0.18, rimColor: '#D5B5A0', xrayCenterScale: 0.22, xrayEdgeScale: 1.18 },
}

export function createSharedDepthCueUniforms(): SharedDepthCueUniforms {
  return {
    uDepthEnabled: { value: 1 },
    uDepthNear: { value: 2.8 },
    uDepthFar: { value: 4.8 },
  }
}

export function computeDepthCueRange(cameraDistanceThree: number): { near: number; far: number } {
  const safeDistance = Number.isFinite(cameraDistanceThree) ? cameraDistanceThree : 3.6
  const near = Math.max(0.15, safeDistance - 0.85)
  const far = Math.max(near + 0.6, safeDistance + 1.05)
  return { near, far }
}

export function getLayerDepthCueProfile(layer: AnatomyLayerId): LayerDepthCueProfile {
  return LAYER_PROFILES[layer] ?? DEFAULT_PROFILE
}

const VERTEX_DECLS = [
  'varying float vDepthCueViewDist;',
  'varying vec3 vDepthCueNormal;',
  'varying vec3 vDepthCueViewDir;',
  '',
].join('\n')

const FRAGMENT_DECLS = [
  'uniform float uDepthEnabled;',
  'uniform float uDepthNear;',
  'uniform float uDepthFar;',
  'uniform float uDepthFade;',
  'uniform float uRimStrength;',
  'uniform vec3 uRimColor;',
  'uniform float uXrayCenterScale;',
  'uniform float uXrayEdgeScale;',
  'uniform float uIsBackPass;',
  'varying float vDepthCueViewDist;',
  'varying vec3 vDepthCueNormal;',
  'varying vec3 vDepthCueViewDir;',
  '',
].join('\n')

const FRAGMENT_BODY = `
vec3 dcN = normalize(vDepthCueNormal);
if (!gl_FrontFacing) dcN = -dcN;
vec3 dcV = normalize(vDepthCueViewDir);
float dcNdotV = clamp(abs(dot(dcN, dcV)), 0.0, 1.0);
if (gl_FragColor.a < 0.985 && uXrayCenterScale < 0.995) {
  float dcGrazing = pow(1.0 - dcNdotV, 1.65);
  float dcSolidBlend = smoothstep(0.54, 0.74, gl_FragColor.a);
  float dcCenter = mix(uXrayCenterScale, 1.0, dcSolidBlend);
  float dcEdge = mix(uXrayEdgeScale, 1.0, dcSolidBlend);
  float dcXrayScale = mix(dcCenter, dcEdge, dcGrazing);
  if (uIsBackPass > 0.5) dcXrayScale *= 0.85;
  gl_FragColor.a = clamp(gl_FragColor.a * dcXrayScale, 0.0, 0.98);
}
if (uDepthEnabled > 0.5) {
  float dcT = clamp((vDepthCueViewDist - uDepthNear) / max(0.001, uDepthFar - uDepthNear), 0.0, 1.0);
  float dcFade = smoothstep(0.0, 1.0, dcT) * uDepthFade;
  vec3 dcObsidian = vec3(0.0044, 0.0048, 0.0056);
  float dcLuma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 dcColor = mix(gl_FragColor.rgb, vec3(dcLuma), dcFade * 0.45);
  gl_FragColor.rgb = mix(dcColor, dcObsidian, dcFade);
  float dcRim = pow(1.0 - dcNdotV, 2.6);
  float dcRimAlphaMask = (uIsBackPass > 0.5 ? 0.22 : 1.0) * mix(0.35, 1.0, gl_FragColor.a);
  gl_FragColor.rgb += uRimColor * (dcRim * uRimStrength * mix(1.0, 0.28, dcT) * dcRimAlphaMask);
}
#include <tonemapping_fragment>`

export function applyDepthCueToShader(
  shader: THREE.WebGLProgramParametersWithUniforms,
  shared: SharedDepthCueUniforms,
  profile: LayerDepthCueProfile,
  isBackPass = false,
): void {
  Object.assign(shader.uniforms, {
    uDepthEnabled: shared.uDepthEnabled,
    uDepthNear: shared.uDepthNear,
    uDepthFar: shared.uDepthFar,
    uDepthFade: { value: profile.depthFade },
    uRimStrength: { value: profile.rimStrength },
    uRimColor: { value: new THREE.Color(profile.rimColor) },
    uXrayCenterScale: { value: profile.xrayCenterScale },
    uXrayEdgeScale: { value: profile.xrayEdgeScale },
    uIsBackPass: { value: isBackPass ? 1 : 0 },
  })

  shader.vertexShader = VERTEX_DECLS + shader.vertexShader
    .replace(
      '#include <defaultnormal_vertex>',
      '#include <defaultnormal_vertex>\nvDepthCueNormal = normalize( transformedNormal );',
    )
    .replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvDepthCueViewDist = -mvPosition.z;\nvDepthCueViewDir = normalize( -mvPosition.xyz );',
    )

  shader.fragmentShader = FRAGMENT_DECLS + shader.fragmentShader.replace(
    '#include <tonemapping_fragment>',
    FRAGMENT_BODY,
  )
}

export function attachAtlasMaterialShader(
  material: THREE.Material,
  {
    layer,
    sharedDepthUniforms,
    boneCutawayCompile,
    isBackPass = false,
  }: {
    layer: AnatomyLayerId
    sharedDepthUniforms: SharedDepthCueUniforms
    boneCutawayCompile?: THREE.Material['onBeforeCompile']
    isBackPass?: boolean
  },
): void {
  const profile = getLayerDepthCueProfile(layer)
  material.customProgramCacheKey = () => (boneCutawayCompile ? 'atlas-cutaway-depthcue-v1' : 'atlas-depthcue-v1')
  material.onBeforeCompile = (shader, renderer) => {
    boneCutawayCompile?.(shader, renderer)
    applyDepthCueToShader(shader, sharedDepthUniforms, profile, isBackPass)
  }
}
