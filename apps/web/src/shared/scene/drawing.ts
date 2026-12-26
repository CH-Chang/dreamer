const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|software/i

export interface Drawing {
  canvas: HTMLCanvasElement
  context: WebGL2RenderingContext
  isSoftware: boolean
}

// A refused context leaves the canvas free, so the second try can use the same one.
export function openDrawing(): Drawing | null {
  const canvas = document.createElement('canvas')
  const open = (failIfMajorPerformanceCaveat: boolean) =>
    canvas.getContext('webgl2', { antialias: false, depth: false, failIfMajorPerformanceCaveat })
  const swift = open(true)
  const context = swift ?? open(false)
  if (!context) return null
  const info = context.getExtension('WEBGL_debug_renderer_info')
  const name = String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER))
  return { canvas, context, isSoftware: !swift || SOFTWARE.test(name) }
}
