// @vitest-environment node
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import {
  applyDepthCueToShader,
  attachAtlasMaterialShader,
  computeDepthCueRange,
  createSharedDepthCueUniforms,
  getLayerDepthCueProfile,
} from '../components/viewport/depthCueShader'

describe('depthCueShader', () => {
  it('computes bounded view-space near and far depth-cue ranges', () => {
    const close = computeDepthCueRange(0.4)
    expect(close.near).toBeGreaterThanOrEqual(0.15)
    expect(close.far).toBeGreaterThanOrEqual(close.near + 0.6)

    const overview = computeDepthCueRange(3.9)
    expect(overview.near).toBeCloseTo(3.05, 4)
    expect(overview.far).toBeCloseTo(4.95, 4)

    const fallback = computeDepthCueRange(Number.NaN)
    expect(Number.isFinite(fallback.near)).toBe(true)
    expect(fallback.far).toBeGreaterThan(fallback.near)
  })

  it('assigns stronger rim and depth fade to vessels and cranial nerves than outer skin, and progressive X-ray transparency', () => {
    const arteries = getLayerDepthCueProfile('arteries')
    const nerves = getLayerDepthCueProfile('cranial_nerves')
    const cortex = getLayerDepthCueProfile('cortex')
    const skin = getLayerDepthCueProfile('skin')
    expect(arteries.rimStrength).toBeGreaterThan(skin.rimStrength)
    expect(nerves.depthFade).toBeGreaterThan(skin.depthFade)
    expect(skin.xrayCenterScale).toBeLessThan(cortex.xrayCenterScale)
    expect(cortex.xrayCenterScale).toBeLessThan(arteries.xrayCenterScale)
  })

  it('injects GLSL depth cue and X-ray uniforms and varyings without colliding with bone cutaway', () => {
    const shared = createSharedDepthCueUniforms()
    const mat = new THREE.MeshStandardMaterial()
    let cutawayCalled = false
    attachAtlasMaterialShader(mat, {
      layer: 'skull',
      sharedDepthUniforms: shared,
      boneCutawayCompile: () => {
        cutawayCalled = true
      },
    })

    expect(mat.customProgramCacheKey()).toBe('atlas-cutaway-depthcue-v1')

    const mockShader = {
      uniforms: {},
      vertexShader: [
        'void main() {',
        '#include <defaultnormal_vertex>',
        '#include <project_vertex>',
        '#include <worldpos_vertex>',
        '}',
      ].join('\n'),
      fragmentShader: [
        'void main() {',
        '#include <clipping_planes_fragment>',
        '#include <tonemapping_fragment>',
        '}',
      ].join('\n'),
    } as unknown as THREE.WebGLProgramParametersWithUniforms

    mat.onBeforeCompile(mockShader, {} as THREE.WebGLRenderer)
    expect(cutawayCalled).toBe(true)
    expect(mockShader.uniforms.uDepthEnabled).toBe(shared.uDepthEnabled)
    expect(mockShader.vertexShader).toContain('vDepthCueViewDist')
    expect(mockShader.vertexShader).toContain('vDepthCueNormal')
    expect(mockShader.vertexShader).toContain('vDepthCueViewDir')
    expect(mockShader.fragmentShader).toContain('uniform float uDepthEnabled;')
    expect(mockShader.fragmentShader).toContain('uniform float uXrayCenterScale;')
    expect(mockShader.fragmentShader).toContain('uniform float uIsBackPass;')
    expect(mockShader.fragmentShader).toContain('dcGrazing')
    expect(mockShader.fragmentShader).toContain('dcSolidBlend')
    expect(mockShader.fragmentShader).toContain('dcRim')

    const plainShader = {
      uniforms: {},
      vertexShader: '#include <defaultnormal_vertex>\n#include <project_vertex>',
      fragmentShader: '#include <tonemapping_fragment>',
    } as unknown as THREE.WebGLProgramParametersWithUniforms
    applyDepthCueToShader(plainShader, shared, getLayerDepthCueProfile('arteries'), true)
    expect(plainShader.uniforms.uRimStrength.value).toBeCloseTo(0.42, 4)
    expect(plainShader.uniforms.uIsBackPass.value).toBe(1)
  })
})
