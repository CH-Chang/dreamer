import { createMemoryStore } from '@dreamer/storage/memory'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHarness } from '../../../../api/test/harness'
import { createFakeIndexedDb } from '../../test/fake-indexed-db'
import { sessionCredentials } from '../../platform/session-credentials'
import { useConnection } from '../../stores/connection'
import { useSession } from '../../stores/session'
import { SecondStepError } from '../../shared/errors'
import {
  callServer,
  endAllSessions,
  endServerSession,
  fetchServer,
  fetchSignInNonce,
  restoreServerSession,
  serverGateway,
  startServerSession,
} from '../server-gateway'

const user = () => useSession.getState().user

describe('server gateway', () => {
  const api = 'https://api.example.com'
  let expected: string[] = []
  let cookie = ''
  let requests: string[] = []
  let clockAhead = 0

  beforeEach(() => {
    cookie = ''
    requests = []
    clockAhead = 0
    const { app } = createHarness({
      publicOrigins: [location.origin, api],
      verifiers: {
        google: async (name, nonces) => {
          expected = nonces
          return { subject: name, email: null, name, photoUrl: null }
        },
      },
      store: createMemoryStore(),
      now: () => new Date(Date.now() + clockAhead),
    })
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      const { pathname, search } = new URL(url, location.origin)
      requests.push(`${init.method ?? 'GET'} ${pathname}`)
      const headers = new Headers(init.headers)
      if (cookie && init.credentials !== 'omit') headers.set('cookie', cookie)
      const response = await app.request(pathname + search, { ...init, headers })
      const set = response.headers.get('set-cookie')
      if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0]
      return response
    })
    useSession.setState({ gateway: serverGateway, status: 'signed-out', user: null, expired: false })
  })

  afterEach(async () => {
    await sessionCredentials.clear()
    useConnection.setState({ serverUrl: '' })
    vi.unstubAllGlobals()
  })

  const start = async (credential: string, options: { acceptedTerms?: boolean } = { acceptedTerms: true }) => {
    const { nonce } = await fetchSignInNonce()
    return startServerSession({ provider: 'google', credential, nonce, ...options })
  }

  const signIn = async (credential = 'ann') => useSession.getState().open(await start(credential))

  it('asks for the terms before the first sign-in', async () => {
    await expect(start('ann', {})).rejects.toMatchObject({ reason: 'needs_terms' })
  })

  it('signs requests and restores the session after a reload', async () => {
    await signIn()
    await serverGateway.dreams.create({ date: '2026-12-01', description: '海' })
    useSession.setState({ status: 'restoring', user: null })
    await restoreServerSession()
    expect(user()?.name).toBe('ann')
    expect(await serverGateway.dreams.listAll()).toHaveLength(1)
  })

  it('signs the query of an address too', async () => {
    await signIn()
    await expect(fetchServer('media/unknown-picture-1?size=thumb', { method: 'GET' })).rejects.toMatchObject({ code: 'not-found' })
    expect(user()).not.toBeNull()
  })

  it('corrects the clock and repeats the request once', async () => {
    await signIn()
    clockAhead = 3_600_000
    requests = []
    expect(await serverGateway.dreams.listAll()).toEqual([])
    expect(requests).toHaveLength(2)
    requests = []
    await serverGateway.dreams.listAll()
    expect(requests).toHaveLength(1)
    clockAhead = 0
    await serverGateway.dreams.listAll()
  })

  it('closes a session that the server no longer accepts', async () => {
    await signIn()
    cookie = '__Host-session=broken'
    await expect(serverGateway.dreams.listAll()).rejects.toMatchObject({ code: 'unauthenticated' })
    expect(useSession.getState()).toMatchObject({ status: 'signed-out', user: null, expired: true })
    expect(requests.at(-1)).toBe('DELETE /api/session')
  })

  it('stays signed in after a wrong code', async () => {
    await signIn()
    vi.stubGlobal('fetch', async () => Response.json({ message: '數字不對', reason: 'wrong_code' }, { status: 401 }))
    await expect(callServer('security/confirm', {})).rejects.toMatchObject({ reason: 'wrong_code' })
    expect(user()).not.toBeNull()
  })

  it('hands on the second step that a sign-in asks for', async () => {
    const secondStep = { ticket: 'ticket', methods: ['totp', 'recovery'] }
    vi.stubGlobal('fetch', async () =>
      Response.json({ message: '請更新', reason: 'needs_second_step', secondStep }, { status: 409 }),
    )
    const refused = startServerSession({ provider: 'google', credential: 'ann', nonce: 'n' })
    await expect(refused).rejects.toBeInstanceOf(SecondStepError)
    await expect(refused).rejects.toMatchObject({ request: secondStep })
  })

  it('drops a cookie without its key and reads public dreams anonymously', async () => {
    await signIn()
    await sessionCredentials.clear()
    useSession.getState().close()
    expect(await serverGateway.dreams.feed()).toEqual({ items: [], nextCursor: null })
    expect(cookie).toBe('')
  })

  it('stays signed in when a restored tab fails to read its key once', async () => {
    const storage = createFakeIndexedDb()
    vi.stubGlobal('indexedDB', storage.indexedDB)
    await signIn()
    vi.resetModules()
    const restored = await import('../server-gateway')
    const { useSession: session } = await import('../../stores/session')
    storage.failNextOpen()
    await restored.restoreServerSession()
    expect(session.getState()).toMatchObject({ status: 'signed-in', user: { name: 'ann' } })
  })

  it('keeps the cookie while the key cannot be read', async () => {
    await signIn()
    const kept = cookie
    vi.resetModules()
    const restored = await import('../server-gateway')
    await restored.restoreServerSession()
    expect(await restored.serverGateway.dreams.feed()).toEqual({ items: [], nextCursor: null })
    expect(cookie).toBe(kept)
  })

  it('stops when another tab signed in as somebody else', async () => {
    await signIn()
    await start('bob')
    requests = []
    await expect(serverGateway.dreams.listAll()).rejects.toMatchObject({ code: 'unauthenticated' })
    expect(requests).toEqual([])
  })

  it('never sends the credentials of one server to another', async () => {
    await signIn()
    useConnection.setState({ serverUrl: 'https://other.example.com' })
    const sent: (string | null)[] = []
    vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
      sent.push(new Headers(init.headers).get('X-Signature'))
      return Response.json({ message: '請先登入' }, { status: 401 })
    })
    useSession.setState({ status: 'restoring', user: null })
    await restoreServerSession()
    await expect(serverGateway.dreams.listAll()).rejects.toMatchObject({ code: 'unauthenticated' })
    useConnection.setState({ serverUrl: '' })
    expect(sent).toEqual([null])
  })

  it('binds the sign-in to the server it talks to', async () => {
    const { nonce, bound } = await fetchSignInNonce()
    useConnection.setState({ serverUrl: api })
    const { bound: elsewhere } = await fetchSignInNonce()
    useConnection.setState({ serverUrl: '' })
    await startServerSession({ provider: 'google', credential: 'ann', nonce, acceptedTerms: true })
    expect(bound).toMatch(/^[0-9a-f]{64}$/)
    expect(expected[0]).toBe(bound)
    expect(expected).not.toContain(elsewhere)
  })

  it.each(['', api])('ends the session on the server %o too', async (serverUrl) => {
    useConnection.setState({ serverUrl })
    await signIn()
    const [stolenCookie, stolenKey] = [cookie, (await sessionCredentials.read())!]
    await endServerSession()
    cookie = stolenCookie
    vi.spyOn(sessionCredentials, 'read').mockResolvedValue(stolenKey)
    await expect(serverGateway.dreams.listAll()).rejects.toMatchObject({ code: 'unauthenticated' })
    vi.restoreAllMocks()
  })

  it('signs out every device', async () => {
    await signIn()
    const other = { cookie, credentials: (await sessionCredentials.read())! }
    await signIn()
    await endAllSessions()
    cookie = other.cookie
    vi.spyOn(sessionCredentials, 'read').mockResolvedValue(other.credentials)
    await expect(serverGateway.dreams.listAll()).rejects.toMatchObject({ code: 'unauthenticated' })
    vi.restoreAllMocks()
  })

  it('forgets everything on sign-out', async () => {
    await signIn()
    await endServerSession()
    expect(cookie).toBe('')
    expect(await sessionCredentials.read()).toBeNull()
  })

  it('explains a lost connection', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    await expect(serverGateway.dreams.feed()).rejects.toThrow('無法連線，請檢查網路後重試')
  })
})
