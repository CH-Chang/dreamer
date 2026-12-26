import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DreamScene, sceneBus } from '..'
import { moodFor } from '../moods'
import { createPace, QUALITY } from '../pace'

describe('sceneBus', () => {
  const actor = { mood: vi.fn(), theme: vi.fn(), pulse: vi.fn(), dive: vi.fn(async () => {}), fly: vi.fn(async () => {}) }
  let detach = () => {}

  afterEach(() => {
    detach()
    vi.clearAllMocks()
  })

  it('finishes at once when no scene is running', async () => {
    await expect(sceneBus.dive(1, 2)).resolves.toBeUndefined()
    await expect(sceneBus.fly({} as DOMRect, 'public')).resolves.toBeUndefined()
    expect(() => sceneBus.pulse()).not.toThrow()
  })

  it('keeps the mood for a scene that arrives later and reports only changes', () => {
    sceneBus.setMood('explore')
    detach = sceneBus.attach(actor)
    expect(sceneBus.getMood()).toBe('explore')
    sceneBus.setMood('explore')
    expect(actor.mood).not.toHaveBeenCalled()
    sceneBus.setMood('feed')
    expect(actor.mood).toHaveBeenCalledOnce()
  })

  it('leaves a newer scene in place when an older one detaches', () => {
    const detachOld = sceneBus.attach({ ...actor, pulse: vi.fn() })
    detach = sceneBus.attach(actor)
    detachOld()
    sceneBus.pulse(3, 4, 0.5)
    expect(actor.pulse).toHaveBeenCalledWith(3, 4, 0.5)
  })
})

describe('moodFor', () => {
  it('recomposes the landing scene for portrait phones', () => {
    expect(moodFor('landing', 390, 844).moonX).toBeLessThan(0.5)
    expect(moodFor('landing', 1440, 900).moonX).toBeGreaterThan(0.5)
  })

  it('puts the candles out behind other pages on phones', () => {
    expect(moodFor('calendar', 1440, 900).tallSize).toBeGreaterThan(0)
    expect(moodFor('calendar', 390, 844).tallSize).toBe(0)
  })

  it('keeps the ink faint behind pages of text', () => {
    expect(moodFor('quiet', 1440, 900).strength).toBeLessThan(moodFor('landing', 1440, 900).strength / 2)
  })
})

describe('createPace', () => {
  afterEach(() => vi.useRealTimers())

  const run = (interval: number, frames: number, { grade = 0, awake = true } = {}) => {
    vi.useFakeTimers({ now: 0, toFake: ['performance'] })
    const pace = createPace(grade)
    let drawn = 0
    for (let i = 1; i <= frames; i++) {
      vi.advanceTimersByTime(interval)
      if (awake) pace.wake()
      if (pace.advance(i * interval, false)) drawn++
      pace.stepDown()
    }
    return { grade: pace.grade, drawn, isExhausted: pace.isExhausted() }
  }

  it('draws every frame after input and half of them when idle', () => {
    expect(run(17, 120).drawn).toBe(120)
    expect(run(17, 120, { awake: false }).drawn).toBe(60)
  })

  it('keeps the grade while frames are on time', () => {
    expect(run(17, 600).grade).toBe(0)
  })

  it('steps down to the lowest grade when frames stay late', () => {
    expect(run(80, 200).grade).toBe(QUALITY.length - 1)
  })

  it('gives up after some seconds of late frames at the lowest grade', () => {
    expect(run(80, 60).isExhausted).toBe(false)
    expect(run(80, 200).isExhausted).toBe(true)
    expect(run(1500, 20).isExhausted).toBe(true)
    expect(run(40, 600, { grade: QUALITY.length - 1 }).isExhausted).toBe(false)
  })

  it('stays at the middle grade on a screen limited to 30 frames', () => {
    expect(run(33, 600, { grade: 1 }).grade).toBe(2)
  })
})

it('shows the still night without WebGL', () => {
  const { container } = render(<DreamScene />)
  expect(container.querySelector('.night-sky')).toBeInTheDocument()
  expect(container.querySelector('canvas')).toBeNull()
})
