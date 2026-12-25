import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createRing } from '../ring'
import { createTitle } from '../title'
import { createUniforms } from '../uniforms'

vi.mock('../seal', () => ({ drawSeal: () => document.createElement('canvas') }))

beforeEach(() => {
  const pen = { scale() {}, fillText() {}, measureText: () => ({ fontBoundingBoxAscent: 8, fontBoundingBoxDescent: 2 }) }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as never)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 50, 50))
})

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

it.each([
  ['title', createTitle, '<h1 data-scene-title><span>夢</span><span>貘</span></h1>'],
  ['ring', createRing, '<div data-circle="0.5"></div>'],
])('shows the %s only while its element is in the page', (_name, create, html) => {
  const part = create(createUniforms(1))
  expect(part.measure(800, 600)).toBe(false)
  expect(part.isShown()).toBe(false)

  document.body.innerHTML = html
  expect(part.measure(800, 600)).toBe(true)
  expect(part.isShown()).toBe(true)
  expect(part.measure(800, 600)).toBe(false)

  document.body.replaceChildren()
  expect(part.isShown()).toBe(false)
  expect(part.measure(800, 600)).toBe(true)
  expect(part.measure(800, 600)).toBe(false)

  document.body.innerHTML = html
  expect(part.measure(800, 600)).toBe(true)
  expect(part.isShown()).toBe(true)
})
