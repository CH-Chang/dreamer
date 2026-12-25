import { describe, expect, it } from 'vitest'
import { createMemoryCounters } from '@dreamer/storage/memory'
import { createHarness, sign, type Session } from './harness'

const path = 'dreams/listAll'

describe('session', () => {
  it('sets a hardened cookie', async () => {
    const { response } = await createHarness().signIn('alice')
    const header = response.headers.get('set-cookie')!
    expect(header).toMatch(/^__Host-session=/)
    for (const attribute of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) expect(header).toContain(attribute)
  })

  it('asks new users to accept the terms first', async () => {
    const { enter } = createHarness()
    const refused = await enter({ credential: 'alice' })
    expect(refused.status).toBe(409)
    expect(refused.headers.get('set-cookie')).toBeNull()
    expect(await refused.json()).toMatchObject({ reason: 'needs_terms' })
    const accepted = await enter({ credential: 'alice', acceptedTerms: true, language: 'en-US' })
    expect(await accepted.json()).toMatchObject({ user: { email: 'alice@example.com', language: 'en-US', role: 'user' } })
    expect((await enter({ credential: 'alice' })).status).toBe(200)
  })

  it('gives separately hosted sites a bearer token instead of a cookie', async () => {
    const { send, enter } = createHarness()
    const response = await enter({ credential: 'alice', acceptedTerms: true, bearer: true })
    expect(response.status).toBe(200)
    expect(response.headers.get('set-cookie')).toBeNull()
    const session = (await response.json()) as Session
    const list = async (origin: string) =>
      send(path, '[]', { ...(await sign(path, '[]', session)), Origin: origin })
    const allowed = await list('https://pages.example')
    expect(allowed.status).toBe(200)
    expect(allowed.headers.get('access-control-allow-origin')).toBe('https://pages.example')
    expect((await list('https://evil.example')).headers.get('access-control-allow-origin')).toBeNull()
  })

  it('serves the configured app origins without cookies', async () => {
    const { app } = createHarness()
    const preflight = (path: string, origin: string, method: string, headers: string) =>
      app.request(`/api/${path}`, {
        method: 'OPTIONS',
        headers: { Origin: origin, 'Access-Control-Request-Method': method, 'Access-Control-Request-Headers': headers },
      })
    const signed = ['authorization', 'x-date', 'x-nonce', 'x-signature']
    for (const origin of ['https://localhost', 'capacitor://localhost']) {
      for (const [path, method, extra] of [['dreams/feed', 'POST', 'content-type'], ['media/file-1', 'GET', 'range']]) {
        const { status, headers } = await preflight(path, origin, method, [...signed, extra].join())
        expect(status).toBe(204)
        expect(headers.get('access-control-allow-origin')).toBe(origin)
        expect(headers.get('access-control-allow-credentials')).toBeNull()
        expect(headers.get('access-control-allow-methods')).toContain(method)
        const allowed = headers.get('access-control-allow-headers')!.toLowerCase().split(',')
        expect(allowed).toEqual(expect.arrayContaining([...signed, extra]))
      }
    }
    for (const origin of ['http://localhost', 'https://localhost:8443', 'https://localhost.evil.example', 'null']) {
      const { headers } = await preflight('dreams/feed', origin, 'POST', 'content-type')
      expect(headers.get('access-control-allow-origin'), origin).toBeNull()
    }
  })

  it('refuses an unknown provider and a taken handle', async () => {
    const { enter, signIn } = createHarness()
    for (const provider of ['facebook', 'constructor', undefined]) {
      expect((await enter({ provider, credential: 'alice', acceptedTerms: true })).status).toBe(400)
    }
    await signIn('alice')
    const taken = await enter({ credential: 'bob', handle: 'alice', acceptedTerms: true })
    expect(taken.status).toBe(409)
    expect(await taken.json()).toMatchObject({ reason: 'handle_taken' })
  })

  it('ends with the account', async () => {
    const { post, signIn } = createHarness()
    const alice = await signIn('alice')
    const deleted = await post('users/deleteAccount', ['alice'], alice)
    expect(deleted.status).toBe(200)
    expect(deleted.headers.get('set-cookie')).toMatch(/^__Host-session=;.*Max-Age=0/)
    for (const [path, input] of [['session/renew', {}], ['ai/polish', { text: '海' }]] as const) {
      expect((await post(path, input, alice)).status, path).toBe(401)
    }
    expect((await post('users/profile', [], alice)).status).toBe(401)
  })

  it('rejects bad credentials and forged or malformed tokens', async () => {
    const { post, send, enter, signIn } = createHarness()
    expect((await enter({ credential: 'bad' })).status).toBe(401)
    const alice = await signIn('alice')
    expect((await post(path, [], { ...alice, cookie: `${alice.cookie.slice(0, -4)}AAAA` })).status).toBe(401)
    for (const Authorization of ['', 'Basic x', 'Bearer x']) {
      const response = await send('dreams/feed', '[]', { 'Content-Type': 'application/json', Authorization })
      expect(response.status, Authorization).toBe(401)
    }
  })

  it('expires after 30 days unless renewed', async () => {
    let time = Date.parse('2026-01-01T00:00:00Z')
    const { signIn, post, send } = createHarness({ now: () => new Date(time), counters: { ...createMemoryCounters(), take: async () => true } })
    const alice = await signIn('alice')
    const signed = (at: string, session: Session) =>
      sign(at, '[]', session, { date: new Date(time).toISOString() })

    time += 29 * 86_400_000
    const renewed = await send('session/renew', '[]', await signed('session/renew', alice))
    expect(await renewed.json()).toEqual({ signingKey: alice.signingKey })
    const cookie = renewed.headers.get('set-cookie')!.split(';')[0]

    time += 2 * 86_400_000
    expect((await send(path, '[]', await signed(path, alice))).status).toBe(401)
    expect((await send(path, '[]', await signed(path, { ...alice, cookie }))).status).toBe(200)
    expect((await post('session/renew', [])).status).toBe(401)
  })
})

describe('signing out', () => {
  it('ends the session on the server, also a renewed one', async () => {
    const { app, post, signIn } = createHarness()
    const alice = await signIn('alice')
    const renewed = await post('session/renew', [], alice)
    const cookie = renewed.headers.get('set-cookie')!.split(';')[0]
    const other = await signIn('alice')
    expect((await app.request('/api/session', { method: 'DELETE', headers: { cookie: alice.cookie } })).status).toBe(204)
    for (const session of [alice, { ...alice, cookie }]) {
      expect((await post('session/renew', [], session)).status).toBe(401)
      expect((await post(path, [], session)).status).toBe(401)
    }
    expect((await post(path, [], other)).status).toBe(200)
  })

  it('ends every device of one person and lets them in again', async () => {
    const { post, signIn } = createHarness()
    const [phone, laptop, bob] = [await signIn('alice'), await signIn('alice'), await signIn('bob')]
    expect((await post('session/end-all', [])).status).toBe(401)
    const ended = await post('session/end-all', [], phone)
    expect(ended.headers.get('set-cookie')).toMatch(/^__Host-session=;.*Max-Age=0/)
    for (const session of [phone, laptop]) expect((await post(path, [], session)).status).toBe(401)
    expect((await post(path, [], bob)).status).toBe(200)
    expect((await post(path, [], await signIn('alice'))).status).toBe(200)
  })

  it('does not wake the sessions of a deleted account when the person returns', async () => {
    const { call, post, signIn } = createHarness()
    const alice = await signIn('alice')
    await call('users/deleteAccount', ['alice'], alice)
    const returned = await signIn('alice')
    expect(returned.user.id).toBe(alice.user.id)
    expect((await post(path, [], alice)).status).toBe(401)
    expect((await post(path, [], returned)).status).toBe(200)
  })
})

describe('request signature', () => {
  it('requires every signature header even for public data', async () => {
    const { send, signIn } = createHarness()
    const headers = await sign('dreams/feed', '[]', await signIn('alice'))
    for (const name of ['X-Date', 'X-Nonce', 'X-Signature']) {
      expect((await send('dreams/feed', '[]', { ...headers, [name]: '' })).status, name).toBe(401)
    }
  })

  it('rejects a changed body, a changed path and another session key', async () => {
    const { send, signIn } = createHarness()
    const alice = await signIn('alice')
    const bob = await signIn('bob')
    const headers = await sign(path, '[]', alice)
    expect((await send(path, '[ ]', headers)).status).toBe(401)
    expect((await send('dreams/feed', '[]', headers)).status).toBe(401)
    expect((await send(path, '[]', await sign(path, '[]', { ...alice, signingKey: bob.signingKey }))).status).toBe(401)
    expect((await send(path, '[]', headers)).status).toBe(200)
  })

  it('accepts each request only once', async () => {
    const { send, signIn } = createHarness()
    const headers = await sign(path, '[]', await signIn('alice'))
    const responses = await Promise.all([1, 2, 3].map(() => send(path, '[]', headers)))
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409, 409])
  })

  it('rejects old and future requests and tells the client the server time', async () => {
    const { send, signIn } = createHarness()
    const alice = await signIn('alice')
    for (const minutes of [-6, 6]) {
      const date = new Date(Date.now() + minutes * 60_000).toISOString()
      const response = await send(path, '[]', await sign(path, '[]', alice, { date }))
      expect(response.status).toBe(403)
      const { serverTime } = (await response.json()) as { serverTime: number }
      expect(Math.abs(serverTime - Date.now())).toBeLessThan(5000)
    }
  })
})
