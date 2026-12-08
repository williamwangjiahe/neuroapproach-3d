const softwareRenderer = /swiftshader|llvmpipe|microsoft basic render driver|software adapter|mesa offscreen|warp/i

export function isSoftwareOrWeakRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext | null | undefined): boolean {
  if (!gl) return false

  try {
    const extension = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer: unknown = extension && gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)
    if (typeof renderer === 'string' && softwareRenderer.test(renderer)) return true
  } catch {
    // The masked renderer may still be available.
  }

  try {
    const renderer: unknown = gl.getParameter(gl.RENDERER)
    return typeof renderer === 'string' && softwareRenderer.test(renderer)
  } catch {
    return false
  }
}
