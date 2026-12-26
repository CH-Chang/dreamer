import { generateKeyPairSync } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { remove, save, stored, type Store, type User } from '@dreamer/core'
import { createD1Driver, createSqlCounters, createSqlStore, type D1Client } from '@dreamer/storage/sql'
import { decodeJwt } from 'jose'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createTestHarness } from 'wrangler'
import { createSessions, createTokens } from '../src/auth'
import { totpCodes, totpStep } from '../src/totp'
import { createAuthenticator } from './authenticator'
import { sign, type Session } from './harness'

const pathOf = (path: string) => fileURLToPath(new URL(path, import.meta.url))
const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
})
const secret = 'workerd-only-secret-workerd-only-0'
const origin = 'https://dreamer.test'
const { assets: _, routes: __, ai: ___, d1_databases, ...config } = JSON.parse(readFileSync(pathOf('../wrangler.jsonc'), 'utf8'))

const server = createTestHarness({
  workers: [
    {
      config: {
        ...config,
        main: pathOf('../src/worker.ts'),
        d1_databases: [{ ...d1_databases[0], migrations_dir: pathOf('../migrations') }],
        vars: {
          GOOGLE_CLIENT_IDS: 'client',
          GCP_PROJECT_ID: 'dreamer-test',
          PUBLIC_ORIGINS: origin,
          SESSION_SECRET: secret,
          GOOGLE_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'reader@example.com', private_key: privateKey }),
        },
      },
    },
  ],
})
let base: URL
let people: Session[]
let store: Store
let sessions: ReturnType<typeof createSessions>

beforeAll(async () => {
  base = (await server.listen()).url
  const worker = server.getWorker<{ DB: D1Client }>()
  await worker.applyD1Migrations('DB' as never)
  const { DB } = (await worker.getEnv()) as unknown as { DB: D1Client }
  const driver = createD1Driver(DB)
  sessions = createSessions(secret, createSqlCounters(driver), () => new Date())
  const users = ['alice', 'bob'].map((handle): User => ({
    id: `id-${handle}`,
    email: '',
    handle,
    handle_changed_at: '',
    name: handle,
    avatar_url: '',
    bio: '',
    default_visibility: 'public',
    role: 'user',
    language: 'zh-TW',
    ai_mode: 'system',
    custom_gcp_project_id: '',
    consented_at: 'now',
    created_at: 'now',
  }))
  store = createSqlStore(driver)
  await store.commit(users.map((user) => save('users', user)))
  people = await Promise.all(users.map(({ id }) => sessions.issue(id)))
}, 120_000)

afterAll(() => server.close())

async function call<T>(session: Session, path: string, ...args: unknown[]): Promise<T> {
  const body = JSON.stringify(args)
  const response = await server.fetch(`/api/${path}`, { method: 'POST', headers: await sign(path, body, session), body })
  if (!response.ok) throw new Error(`${path} responded with ${response.status}: ${await response.text()}`)
  return (await response.json()) as T
}

async function connect(session: Session) {
  const { ticket } = await call<{ ticket: string }>(session, 'realtime')
  const url = new URL(`/api/realtime?ticket=${ticket}`, base)
  url.protocol = 'ws:'
  const socket = new WebSocket(url, { headers: { Origin: origin } } as unknown as string[])
  const received: string[] = []
  socket.addEventListener('message', ({ data }) => received.push(String(data)))
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve)
    socket.addEventListener('error', reject)
  })
  return { socket, received }
}

it('writes to D1 and signals an open page, also after it slept', async () => {
  const [alice, bob] = people
  const { socket, received } = await connect(bob)
  await call(alice, 'social/follow', 'bob')
  await expect.poll(() => received).toEqual([JSON.stringify({ type: 'follow', handle: 'alice' })])
  await call(bob, 'social/follow', 'alice')

  await server.getWorker().evictDurableObject('INBOX' as never, { name: 'id-bob', webSockets: 'hibernate' })
  received.length = 0
  socket.send('ping')
  await expect.poll(() => received).toEqual(['pong'])
  received.length = 0
  const send = (clientId: string) => call(alice, 'messages/send', { handle: 'bob', clientId, text: '嗨' })
  await Promise.all([send('a'), send('b'), send('a')])
  await expect.poll(() => received).toHaveLength(2)
  expect(received[0]).toBe(JSON.stringify({ type: 'message', handle: 'alice' }))
  expect(await call(bob, 'messages/conversations', 'open')).toMatchObject({ items: [{ state: 'open', unread: 2 }] })
  expect(await call(bob, 'messages/unread')).toEqual({ open: 1, requests: 0, matches: 0 })

  await call(alice, 'social/block', 'bob')
  await expect(call(bob, 'messages/send', { handle: 'alice', clientId: 'c', text: '嗨' })).rejects.toThrow('409')

  const closed = new Promise((resolve) => socket.addEventListener('close', resolve))
  await call(bob, 'session/end-all')
  await closed
}, 60_000)

it('checks passkeys and codes in workerd', async () => {
  const session = await sessions.issue('id-bob')
  const post = async (path: string, value: object, isSigned = true) => {
    const body = JSON.stringify(value)
    const headers = isSigned ? await sign(path, body, session) : { 'Content-Type': 'application/json' }
    const response = await server.fetch(`/api/${path}`, { method: 'POST', headers, body })
    if (!response.ok) throw new Error(`${path} responded with ${response.status}: ${await response.text()}`)
    return (await response.json()) as any
  }
  const confirmations = createTokens(secret, 'dreamer-confirmation', 60_000, () => new Date())
  const confirmation = await confirmations.issue('id-bob', { session: decodeJwt(session.token).jti, method: 'google' })
  const device = createAuthenticator(origin)
  const { options } = await post('security/passkeys/begin', { confirmation })
  await post('security/passkeys/finish', { confirmation, passkey: device.create(options), name: '手機' })
  const request = await post('passkeys/challenge', {}, false)
  const passkey = device.get(request.options)
  expect(await post('session/passkey', { passkey }, false)).toMatchObject({ user: { handle: 'bob' } })

  const begun = await post('security/totp/begin', { confirmation })
  const [code] = await totpCodes(begun.secret, [totpStep(new Date())])
  const { recoveryCodes } = await post('security/totp/finish', { confirmation, pending: begun.pending, code })
  expect(recoveryCodes).toHaveLength(10)
}, 60_000)

it('gives up a whole batch on D1 when an expected row changed', async () => {
  const alice = (await store.users.get('id-alice'))!
  const changes = [remove('users', 'id-bob'), save('users', { ...alice, name: 'A' })]
  await expect(store.commit(changes, stored('users', [{ ...alice, name: 'B' }]))).rejects.toMatchObject({ reason: 'changed' })
  expect(await store.users.keys()).toHaveLength(2)
  await store.commit(changes, stored('users', [alice]))
  expect(await store.users.find()).toEqual([{ ...alice, name: 'A' }])
})
