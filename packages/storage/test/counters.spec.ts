import type { Counters } from '@dreamer/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryCounters } from '../src/memory'
import { createSqlCounters } from '../src/sql'
import { createSqlite } from './stores'

afterEach(() => vi.useRealTimers())

const expiresAt = Date.now() + 3_600_000
const slot = (id: string, limit: number) => ({ id, limit, expiresAt })

describe.each<[string, () => Promise<Counters>]>([
  ['memory', async () => createMemoryCounters()],
  ['sqlite', async () => createSqlCounters(await createSqlite())],
])('%s counters', (_, create) => {
  it('never pass a limit, however many ask at once', async () => {
    const counters = await create()
    const taken = await Promise.all(Array.from({ length: 20 }, () => counters.take(slot('a', 3))))
    expect(taken.filter(Boolean)).toHaveLength(3)
    expect((await counters.read('a', 'b')).get('a')).toBe(3)
    expect(await counters.take(slot('b', 0))).toBe(false)
  })

  it('take every slot or none', async () => {
    const counters = await create()
    await counters.take(slot('full', 1))
    expect(await counters.take(slot('a', 5), slot('full', 1))).toBe(false)
    expect((await counters.read('a')).get('a') ?? 0).toBe(0)
    expect(await counters.take(slot('a', 5), slot('b', 5))).toBe(true)
    expect(await counters.read('a', 'b')).toEqual(new Map([['a', 1], ['b', 1]]))
  })

  it('take several at once, but never past the limit', async () => {
    const counters = await create()
    expect(await counters.take({ ...slot('a', 5), amount: 4 })).toBe(true)
    expect(await counters.take({ ...slot('a', 5), amount: 2 })).toBe(false)
    expect(await counters.take(slot('a', 5))).toBe(true)
    expect(await counters.take({ ...slot('b', 5), amount: 6 })).toBe(false)
    expect(await counters.read('a')).toEqual(new Map([['a', 5]]))
  })

  it('get slots back, but never below zero', async () => {
    const counters = await create()
    await counters.take(slot('a', 1), slot('b', 1))
    await counters.giveBack('a', 'b')
    await counters.giveBack('a', 'missing')
    expect([await counters.take(slot('a', 1)), await counters.take(slot('a', 1))]).toEqual([true, false])
  })

  it('forget a counter after it expires', async () => {
    vi.useFakeTimers({ now: 1_000_000 })
    const counters = await create()
    const take = () => counters.take({ id: 'a', limit: 1, expiresAt: 1_120_000 })
    await counters.take({ id: 'long', limit: 1, expiresAt: 9_000_000 })
    expect(await take()).toBe(true)
    vi.advanceTimersByTime(119_000)
    expect(await take()).toBe(false)
    vi.advanceTimersByTime(62_000)
    expect(await take()).toBe(true)
    expect((await counters.read('long')).get('long')).toBe(1)
  })
})
