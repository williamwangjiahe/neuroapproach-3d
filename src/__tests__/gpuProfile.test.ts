import { describe, expect, it, vi } from 'vitest'
import { isSoftwareOrWeakRenderer } from '../components/viewport/gpuProfile'

const maskedRenderer = 0x1f01
const unmaskedRenderer = 0x9246

function makeContext(renderer: string | null, masked = 'WebKit WebGL') {
  return {
    RENDERER: maskedRenderer,
    getExtension: vi.fn(() => renderer === null ? null : { UNMASKED_RENDERER_WEBGL: unmaskedRenderer }),
    getParameter: vi.fn((parameter: number) => parameter === unmaskedRenderer ? renderer : masked),
  }
}

describe('isSoftwareOrWeakRenderer', () => {
  it.each([
    'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))',
    'llvmpipe (LLVM 19.1.7, 256 bits)',
    'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)',
    'ANGLE (Microsoft, D3D12WARP)',
    'Mesa OffScreen',
    'Software Adapter',
  ])('detects %s', (renderer) => {
    expect(isSoftwareOrWeakRenderer(makeContext(renderer) as unknown as WebGLRenderingContext)).toBe(true)
  })

  it.each(['ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)', 'ANGLE Metal Renderer: Apple M4'])('keeps %s in normal mode', (renderer) => {
    expect(isSoftwareOrWeakRenderer(makeContext(renderer) as unknown as WebGL2RenderingContext)).toBe(false)
  })

  it('uses the masked renderer when debug information is unavailable or blocked', () => {
    const gl = makeContext(null, 'SwiftShader')
    expect(isSoftwareOrWeakRenderer(gl as unknown as WebGLRenderingContext)).toBe(true)
    gl.getExtension.mockImplementation(() => { throw new Error('extension blocked') })
    expect(isSoftwareOrWeakRenderer(gl as unknown as WebGLRenderingContext)).toBe(true)
  })

  it('keeps normal mode without a context or usable renderer information', () => {
    expect(isSoftwareOrWeakRenderer(null)).toBe(false)
    expect(isSoftwareOrWeakRenderer(undefined)).toBe(false)
    const gl = makeContext('unknown')
    gl.getParameter.mockImplementation(() => { throw new Error('context lost') })
    expect(isSoftwareOrWeakRenderer(gl as unknown as WebGLRenderingContext)).toBe(false)
  })
})
