import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { useMotion } from '../../ui/motion/calm'

class NeverObserver {
  observe() {}
  disconnect() {}
}

let engraving: typeof import('..')

beforeAll(async () => {
  vi.stubGlobal('Path2D', class {})
  vi.stubGlobal('ResizeObserver', NeverObserver)
  for (const side of ['clientWidth', 'clientHeight', 'offsetWidth', 'offsetHeight'] as const) {
    vi.spyOn(HTMLElement.prototype, side, 'get').mockReturnValue(300)
  }
  engraving = await import('..')
})

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  useMotion.setState({ isSlow: false })
})

afterAll(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.each<[string, () => ReactElement]>([
  ['plate', () => <engraving.Plate picture={{ kind: 'sky', dreams: 3 }} />],
  ['cover', () => <engraving.Cover kind="sea" seed="a" />],
  ['beast', () => <engraving.Beast dreams={3} />],
  ['blank', () => <engraving.Blank />],
])('keeps the page and rests when the %s gets no canvas', (_, picture) => {
  render(
    <>
      <p>夢</p>
      {picture()}
    </>,
  )
  expect(screen.getByText('夢')).toBeInTheDocument()
  expect(useMotion.getState().isSlow).toBe(true)
})
