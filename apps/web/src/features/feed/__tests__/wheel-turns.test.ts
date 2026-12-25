import { describe, expect, it } from 'vitest'
import { createWheelTurns } from '../wheel-turns'

const FRAME = 16

function play(...gestures: { at: number; deltas: number[]; every?: number }[]) {
  const turn = createWheelTurns()
  return gestures.map(({ at, deltas, every = FRAME }) =>
    deltas.reduce((sum, delta, index) => sum + turn(delta, at + index * every), 0),
  )
}

const inertia = (peak: number, length: number) =>
  Array.from({ length }, (_, index) => Math.max(1, Math.round(peak * 0.97 ** index)))

describe('wheel turns', () => {
  it('moves one dream for one notch, one big gesture and one upward gesture', () => {
    expect(play({ at: 0, deltas: [100] }, { at: 1000, deltas: [400] }, { at: 2000, deltas: [-100, -100] })).toEqual([
      1, 1, -1,
    ])
  })

  it('does not turn again during two seconds of trackpad inertia', () => {
    expect(play({ at: 0, deltas: [2, 6, 18, 60, ...inertia(140, 120)] })).toEqual([1])
  })

  it('takes a fresh swipe out of fading inertia as the next gesture', () => {
    const first = [20, 80, ...inertia(120, 78)]
    expect(play({ at: 0, deltas: first }, { at: first.length * FRAME, deltas: [60, 140, ...inertia(140, 60)] })).toEqual([1, 1])
  })

  it('ignores a wheel that barely moves', () => {
    expect(play({ at: 0, deltas: [1, 1, 2] })).toEqual([0])
  })
})
