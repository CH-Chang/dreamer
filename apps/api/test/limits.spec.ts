import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { DEFAULT_LIMITS, TEXT_DAILY_LIMIT, type ArtworkView } from '@dreamer/core'
import { createMemoryCounters, createMemoryStore } from '@dreamer/storage/memory'
import { createSqlCounters, createSqliteDriver, createSqlStore, migrate, type SqlDriver } from '@dreamer/storage/sql'
import { describe, expect, it } from 'vitest'
import { addressKey, createCounterRates, isWrite, ratesPerMinute } from '../src/limits'
import { createHarness, type Session } from './harness'

const lag = () => new Promise((resolve) => setTimeout(resolve, Math.random() * 5))

async function createSlowHarness() {
  const driver = createSqliteDriver(new DatabaseSync(':memory:'))
  await migrate(driver)
  const slow: SqlDriver = {
    async all(statement) {
      await lag()
      const rows = await driver.all(statement)
      await lag()
      return rows
    },
    async batch(statements) {
      await lag()
      const answers = await driver.batch(statements)
      await lag()
      return answers
    },
  }
  const harness = createHarness({ store: createSqlStore(slow), counters: createSqlCounters(slow) })
  harness.upstream.respond = () => Response.json({ candidates: [{ content: { parts: [{ text: '好' }] } }] })
  return harness
}

describe('paid calls', () => {
  it('stay within the personal limit when everything is sent at once', async () => {
    const { signIn, createDream, begin, post, call, calls } = await createSlowHarness()
    const alice = await signIn('alice')
    const dream = await createDream(alice)
    const works = await Promise.all(Array.from({ length: 25 }, () => begin(alice, dream.id)))
    const answers = await Promise.all(works.map(({ id }) => post(`ai/artworks/${id}`, [], alice)))
    const { daily_limit } = DEFAULT_LIMITS.comic
    expect(answers.filter(({ status }) => status === 200)).toHaveLength(daily_limit)
    expect(calls).toHaveLength(daily_limit)
    expect(await call('artworks/usage', ['comic'], alice)).toMatchObject({ daily: daily_limit })
  })

  it('stay charged when the run is reported as failed at the same moment', { timeout: 20_000 }, async () => {
    const { signIn, createDream, begin, post, call, calls } = await createSlowHarness()
    const alice = await signIn('alice')
    const dream = await createDream(alice)
    for (let round = 0; round < 8; round++) {
      const { id } = await begin(alice, dream.id)
      await Promise.all([post('artworks/fail', [id], alice), post(`ai/artworks/${id}`, [], alice)])
    }
    expect(await call('artworks/usage', ['comic'], alice)).toMatchObject({ daily: calls.length })
  })

  it('stay within the cap of the whole site', async () => {
    const { signIn, promote, createDream, begin, post, call, calls } = await createSlowHarness()
    const keeper = await signIn('keeper')
    await promote(keeper)
    await call('rateLimits/saveSite', ['comic', { daily_limit: 3, monthly_limit: 300 }], keeper)
    await call('rateLimits/saveSite', ['text', { daily_limit: 2, monthly_limit: 5000 }], keeper)
    const runs = await Promise.all(
      ['alice', 'bob'].map(async (name) => {
        const session = await signIn(name)
        const dream = await createDream(session)
        const works: ArtworkView[] = await Promise.all([1, 2, 3].map(() => begin(session, dream.id)))
        return works.map(({ id }) => ({ id, session }))
      }),
    )
    const draw = ({ id, session }: { id: string; session: Session }) => post(`ai/artworks/${id}`, [], session)
    const drawn = await Promise.all(runs.flat().map(draw))
    const polished = await Promise.all(runs.flat().map(({ session }) => post('ai/polish', { text: '海' }, session)))
    expect(calls).toHaveLength(5)
    for (const refused of [...drawn, ...polished].filter(({ status }) => status !== 200)) {
      expect(refused.status).toBe(429)
      expect(await refused.json()).toEqual({ message: '今天全站的 AI 額度用完了，明天再來' })
    }
    expect(await call('rateLimits/listSite', [], keeper)).toEqual([
      { type: 'comic', daily: 3, monthly: 3, daily_limit: 3, monthly_limit: 300 },
      { type: 'video', daily: 0, monthly: 0, daily_limit: 10, monthly_limit: 100 },
      { type: 'text', daily: 2, monthly: 2, daily_limit: 2, monthly_limit: 5000 },
    ])
  })
})

it('keeps the text quota and the personal limit of a person who signs up again', async () => {
  const { signIn, promote, call, post, upstream } = createHarness()
  upstream.respond = () => Response.json({ candidates: [{ content: { parts: [{ text: '好' }] } }] })
  const keeper = await signIn('keeper')
  await promote(keeper)
  const alice = await signIn('alice')
  await call('rateLimits/save', [{ type: 'comic', scope: 'alice', daily_limit: 0, monthly_limit: 0 }], keeper)
  for (let count = 0; count < TEXT_DAILY_LIMIT; count++) await post('ai/polish', { text: '海' }, alice)
  await call('users/deleteAccount', ['alice'], alice)
  const returned = await signIn('alice')
  expect((await post('ai/polish', { text: '海' }, returned)).status).toBe(429)
  expect(await call('artworks/usage', ['comic'], returned)).toMatchObject({ daily_limit: 0, monthly_limit: 0 })
})

describe('request rates', () => {
  it('count visitors by address and members by account', async () => {
    const asked: string[] = []
    const harness = createHarness({
      checkRate: async (rate, key) => {
        asked.push(`${rate} ${key}`)
        return true
      },
    })
    const alice = await harness.signIn('alice')
    const dream = await harness.createDream(alice)
    const { id } = await harness.begin(alice, dream.id)
    harness.upstream.respond = () => Response.json({})
    asked.length = 0
    await harness.post('dreams/feed', [])
    await harness.post('dreams/listAll', [], alice)
    await harness.post('artworks/fail', [id], alice)
    await harness.post(`ai/artworks/${id}`, [], alice)
    const user = `user ${alice.user.id}`
    expect(asked).toEqual([
      'address 203.0.113.1',
      user,
      user,
      `write ${alice.user.id}`,
      user,
      `ai ${alice.user.id}`,
    ])
  })

  it('answer 429 before anything is read or paid', async () => {
    let refused = ''
    const harness = createHarness({ checkRate: async (rate) => rate !== refused })
    const alice = await harness.signIn('alice')
    refused = 'ai'
    expect((await harness.post('ai/polish', { text: '海' }, alice)).status).toBe(429)
    refused = 'write'
    expect((await harness.post('dreams/create', [{ date: '2026-12-01', description: '海' }], alice)).status).toBe(429)
    refused = 'session'
    expect((await harness.enter({ credential: 'bob', acceptedTerms: true })).status).toBe(429)
    refused = 'address'
    expect((await harness.post('dreams/feed', [])).status).toBe(429)
    expect((await harness.post('dreams/feed', [], alice)).status).toBe(200)
    expect(harness.calls).toHaveLength(0)
  })

  it('open again in the next minute', async () => {
    let time = Date.parse('2099-01-01T00:00:59Z')
    const check = createCounterRates(createMemoryCounters(), () => new Date(time))
    for (let count = 0; count < ratesPerMinute.ai; count++) expect(await check('ai', 'a')).toBe(true)
    expect([await check('ai', 'a'), await check('ai', 'b'), await check('write', 'a')]).toEqual([false, true, true])
    time += 1_000
    expect(await check('ai', 'a')).toBe(true)
  })

  it('have the same numbers in the Worker', () => {
    const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8')) as {
      ratelimits: { name: string; simple: { limit: number; period: number } }[]
    }
    expect(config.ratelimits.map(({ name, simple }) => [name, simple])).toEqual(
      Object.entries(ratesPerMinute).map(([rate, limit]) => [`RATE_${rate.toUpperCase()}`, { limit, period: 60 }]),
    )
  })

  it('treat one IPv6 network as one address', () => {
    expect(addressKey('203.0.113.9')).toBe('203.0.113.9')
    expect(addressKey('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1:2')
  })

  it('know which methods write', () => {
    expect(['create', 'deleteAccount', 'saveSite', 'setOperation', 'follow', 'send', 'read', 'report', 'resolveReport', 'join', 'leave', 'invite', 'skip', 'setReveal', 'close'].every(isWrite)).toBe(true)
    expect(['list', 'feed', 'get', 'usage', 'profile', 'followers', 'following', 'blocked', 'reports', 'unread', 'open', 'today', 'chat', 'chats', 'messages'].some(isWrite)).toBe(false)
  })
})

it('limits how much one person adds in a day', async () => {
  const { signIn, createDream, post } = createHarness({ store: createMemoryStore() })
  const alice = await signIn('alice')
  for (let count = 0; count < 100; count++) await createDream(alice, 'private')
  const refused = await post('dreams/create', [{ date: '2026-12-01', description: '海' }], alice)
  expect(refused.status).toBe(429)
  expect(await refused.json()).toEqual({ message: '今天新增得太多了，明天再來' })
})

it('sends strict headers with every answer', async () => {
  const { headers } = await createHarness().get('health')
  expect(headers.get('content-security-policy')).toBe("default-src 'none'; frame-ancestors 'none'")
  expect(headers.get('strict-transport-security')).toBe('max-age=31536000')
  expect(headers.get('x-content-type-options')).toBe('nosniff')
  expect(headers.get('x-frame-options')).toBe('DENY')
})
