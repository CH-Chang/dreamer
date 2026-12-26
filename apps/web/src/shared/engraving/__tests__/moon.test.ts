import { expect, it } from 'vitest'
import { litPath, phaseName, phaseOf } from '../moon'

it.each([
  ['2026-12-09T00:52Z', 0, '新月'],
  ['2026-12-17T05:43Z', 0.25, '上弦月'],
  ['2026-12-24T01:28Z', 0.5, '滿月'],
])('knows the moon of %s', (moment, phase, name) => {
  const found = phaseOf(new Date(moment))
  const apart = Math.abs(found - phase)
  expect(Math.min(apart, 1 - apart)).toBeLessThan(0.01)
  expect(phaseName(found)).toBe(name)
})

it('lights the right side while the moon grows and the left side after', () => {
  expect(litPath(0.25, 10)).toContain('A10 10 0 0 1 0 10')
  expect(litPath(0.75, 10)).toContain('A10 10 0 0 0 0 10')
})
