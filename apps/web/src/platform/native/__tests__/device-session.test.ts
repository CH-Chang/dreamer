import type { User } from '@dreamer/core'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createFakeIndexedDb } from '../../../test/fake-indexed-db'

const server = 'https://dreamer.example.com'
const ann = { id: 'ann' } as User
const issued = { server, token: 'token', signingKey: 'key' }

let shared: object | undefined

const session = {
  read: vi.fn(async () => ({ credentials: shared })),
  save: vi.fn(async (saved: { server?: string; user: object; token?: string }) => {
    const isShared = saved.server === server
    if (isShared) shared = { server, userId: (saved.user as User).id, token: saved.token, issuedAt: 1 }
    return { isShared }
  }),
  clear: vi.fn(async () => void (shared = undefined)),
  sign: vi.fn(async ({ text }: { text: string }) => ({ signature: text })),
}

beforeEach(() => {
  shared = undefined
  vi.resetModules()
  vi.stubGlobal('indexedDB', createFakeIndexedDb().indexedDB)
  vi.doMock('..', () => ({ isAndroid: true }))
  vi.doMock('../device-session-plugin', () => ({ DeviceSession: session }))
})

afterEach(() => {
  vi.doUnmock('..')
  vi.doUnmock('../device-session-plugin')
  vi.unstubAllGlobals()
})

const open = async () => (await import('../../session-credentials')).sessionCredentials

it('keeps the session on the device, without its key', async () => {
  const credentials = await open()
  await credentials.save(ann, issued)
  const read = await credentials.read()
  expect(read).toMatchObject({ userId: 'ann', token: 'token' })
  expect(read?.signingKey).toBeUndefined()
  await credentials.clear()
  expect(await credentials.read()).toBeNull()
})

it('keeps the session of another server to itself', async () => {
  const credentials = await open()
  await credentials.save(ann, { ...issued, server: 'https://other.example.com' })
  expect(shared).toBeUndefined()
  expect((await credentials.read())?.signingKey).toBeDefined()
})

it('has the device sign the text of a request', async () => {
  const { deviceSession } = await import('../device-session')
  const signature = await deviceSession.sign({ method: 'POST', path: '/api/x', date: 'd', nonce: 'n', body: new Uint8Array() })
  expect(signature).toMatch(/^DREAMER-HMAC-SHA256\nPOST\n\/api\/x\nd\nn\n[0-9a-f]{64}$/)
})
