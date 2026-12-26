import { afterEach, expect, it, vi } from 'vitest'
import { openDrawing } from '../drawing'

afterEach(() => vi.restoreAllMocks())

const gpu = 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)'
const contextOf = (name: string) => ({ getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }), getParameter: () => name })

function drawWith(name: string | null, refusesSlow = false) {
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
  getContext.mockImplementation(((_type: string, { failIfMajorPerformanceCaveat }: WebGLContextAttributes) =>
    name === null || (refusesSlow && failIfMajorPerformanceCaveat) ? null : contextOf(name)) as never)
  return { drawing: openDrawing(), canvases: new Set(getContext.mock.contexts).size, tries: getContext.mock.calls.length }
}

it('takes one context where a GPU draws', () => {
  expect(drawWith(gpu)).toMatchObject({ drawing: { isSoftware: false }, tries: 1 })
})

it.each(['Google SwiftShader', 'llvmpipe (LLVM 15.0.7, 256 bits)', 'softpipe', 'ANGLE (Microsoft, Microsoft Basic Render Driver)'])(
  'knows %s as software',
  (name) => expect(drawWith(name).drawing?.isSoftware).toBe(true),
)

it('keeps to one canvas when the browser warns of slow drawing', () => {
  expect(drawWith(gpu, true)).toMatchObject({ drawing: { isSoftware: true }, canvases: 1, tries: 2 })
})

it('has no drawing without WebGL', () => expect(drawWith(null).drawing).toBeNull())
