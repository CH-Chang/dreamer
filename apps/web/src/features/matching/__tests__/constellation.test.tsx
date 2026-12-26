import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Constellation } from '../Constellation'
import { topicsFor } from '../topics'

it.each([
  [1, false, 2, 0],
  [2, false, 6, 4],
  [3, false, 10, 8],
  [4, false, 12, 10],
  [4, true, 12, 11],
])('lights stage %i from both sides', (stage, joined, stars, lines) => {
  const { container } = render(<Constellation seed="code" stage={stage} joined={joined} />)
  expect(container.querySelectorAll('.constellation-star[data-lit]')).toHaveLength(stars)
  expect(container.querySelectorAll('svg > path[data-lit]')).toHaveLength(lines)
})

it('offers topics about shared omens and general ones', () => {
  const first = topicsFor(['sea'], 0)
  expect(first).toHaveLength(3)
  expect(first.some((topic) => topic.includes('海'))).toBe(true)
  expect(topicsFor([], 1)).not.toEqual(topicsFor([], 0))
})
