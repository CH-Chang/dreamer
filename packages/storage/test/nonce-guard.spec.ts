import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryNonceGuard } from '../src/memory'
import { createSqlNonceGuard } from '../src/sql'
import { createSqlite } from './stores'

afterEach(() => vi.useRealTimers())

it.each([
  ['memory', async () => createMemoryNonceGuard()],
  ['sqlite', async () => createSqlNonceGuard(await createSqlite())],
])('%s accepts a nonce once until it expires', async (_, create) => {
  vi.useFakeTimers({ now: 1_000_000 })
  const claim = await create()
  const expiresAt = Date.now() + 120_000
  const claims = await Promise.all([claim('a', expiresAt), claim('a', expiresAt)])
  expect(claims.filter(Boolean)).toHaveLength(1)
  expect(await claim('b', expiresAt)).toBe(true)
  vi.advanceTimersByTime(119_000)
  expect(await claim('a', expiresAt)).toBe(false)
  vi.advanceTimersByTime(62_000)
  expect(await claim('a', Date.now() + 120_000)).toBe(true)
})
