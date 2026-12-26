import type { ConversationView, MessageView } from '@dreamer/core'
import { describe, expect, it, vi } from 'vitest'
import { createHarness, sign, type Session } from './harness'

async function withFriends() {
  const harness = createHarness()
  const alice = await harness.signIn('alice')
  const bob = await harness.signIn('bob')
  await harness.call('social/follow', ['bob'], alice)
  await harness.call('social/follow', ['alice'], bob)
  const file = { mimeType: 'audio/webm', size: '2048', properties: { dreamerMessage: alice.user.id } }
  harness.upstream.respond = ({ url }) =>
    url.includes('fields=') ? Response.json(file) : new Response('voice', { headers: { 'Content-Type': file.mimeType } })
  const attachment = { kind: 'audio', url: 'drive://voice', name: '錄音', size: 1, seconds: 3 }
  const send = (session: Session, handle: string, fields: object = {}) =>
    harness.post('messages/send', [{ handle, clientId: crypto.randomUUID(), text: '嗨', ...fields }], session)
  return { ...harness, alice, bob, file, attachment, send }
}

describe('attachments', () => {
  it('reach the two people of the conversation only', async () => {
    const { send, get, call, signIn, alice, bob, attachment, calls } = await withFriends()
    const sent = (await (await send(alice, 'bob', { attachment })).json()) as MessageView
    expect(sent.attachment).toEqual({ ...attachment, size: 2048 })
    expect(calls[0].url).toContain('/files/voice?fields=mimeType,size,properties')
    for (const session of [alice, bob]) {
      const response = await get('media/voice', session)
      expect([response.status, response.headers.get('content-type')]).toEqual([200, 'audio/webm'])
    }
    for (const session of [undefined, await signIn('eve')]) expect((await get('media/voice', session)).status).toBe(404)
    expect((await get('media/voice?size=thumb', bob)).status).toBe(404)
    await call('messages/unsend', [sent.id], alice)
    expect((await get('media/voice', bob)).status).toBe(404)
  })

  it('must be uploaded for a message by the sender, in a safe format', async () => {
    const { send, alice, bob, attachment, file } = await withFriends()
    expect((await send(bob, 'alice', { attachment })).status).toBe(400)
    for (const mimeType of ['image/svg+xml', 'text/html', 'audio/x-evil', 'video/mp4']) {
      file.mimeType = mimeType
      expect((await send(alice, 'bob', { attachment })).status, mimeType).toBe(400)
    }
  })

  it('that are gone change no dream', async () => {
    const { send, get, store, createDream, alice, bob, attachment, upstream } = await withFriends()
    const dream = await createDream(alice)
    await send(alice, 'bob', { attachment })
    upstream.respond = () => new Response('', { status: 404 })
    const response = await get('media/voice', bob)
    expect([response.status, await response.json()]).toEqual([404, expect.objectContaining({ reason: 'gone' })])
    expect(await store.dreams.get(dream.id)).toMatchObject({ visibility: 'public' })
    expect(await store.editLogs.count()).toBe(0)
  })
})

it('validates what is sent', async () => {
  const { send, post, alice } = await withFriends()
  expect((await send(alice, 'bob', { text: 'x'.repeat(2_001) })).status).toBe(400)
  expect((await send(alice, 'bob', { text: 5 })).status).toBe(400)
  expect((await post('messages/conversations', ['hidden'], alice)).status).toBe(400)
  expect((await post('social/report', [{ type: 'user', target: 'bob', reason: 'bored', note: '' }], alice)).status).toBe(400)
  expect((await post('messages/unread', [])).status).toBe(401)
})

describe('live updates', () => {
  const socket = { Upgrade: 'websocket', Origin: 'https://pages.example' }

  it('are replaced by polling where there is no object for them', async () => {
    const { post, get, signIn } = createHarness()
    expect((await post('realtime', [])).status).toBe(401)
    expect(await (await post('realtime', [], await signIn('alice'))).json()).toEqual({ ticket: null })
    expect((await get('realtime?ticket=x', undefined, socket)).status).toBe(404)
  })

  async function withRealtime(signal = vi.fn(async () => {})) {
    const connect = vi.fn(async () => new Response('connected'))
    const close = vi.fn(async () => {})
    const harness = createHarness({ realtime: { connect, signal, close } })
    const waiting: Promise<unknown>[] = []
    const context = { waitUntil: (work: Promise<unknown>) => void waiting.push(work), passThroughOnException() {}, props: {} }
    const post = async (path: string, args: unknown[], session: Session) => {
      const body = JSON.stringify(args)
      const headers = await sign(path, body, session)
      return harness.app.request(`/api/${path}`, { method: 'POST', headers, body }, {}, context)
    }
    return { ...harness, post, connect, signal, close, waiting }
  }

  it('open once with a ticket from an allowed page', async () => {
    const { get, post, signIn, connect } = await withRealtime()
    const alice = await signIn('alice')
    const { ticket } = (await (await post('realtime', [], alice)).json()) as { ticket: string }
    const path = `realtime?ticket=${ticket}`
    expect((await get(path)).status).toBe(426)
    expect((await get(path, undefined, { ...socket, Origin: 'https://evil.example' })).status).toBe(403)
    expect((await get(path, undefined, { Upgrade: 'websocket' })).status).toBe(403)
    expect((await get(`realtime?ticket=${alice.cookie.split('=')[1]}`, undefined, socket)).status).toBe(401)
    expect(connect).not.toHaveBeenCalled()
    expect(await (await get(path, undefined, socket)).text()).toBe('connected')
    expect(connect).toHaveBeenCalledWith(alice.user.id, expect.any(Request))
    expect((await get(path, undefined, socket)).status).toBe(401)
    expect((await get('media/voice', undefined, { Authorization: `Bearer ${ticket}` })).status).toBe(401)
  })

  it('follow the answer, and a failing one never fails the message', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { post, signIn, signal, waiting, close } = await withRealtime(vi.fn(async () => Promise.reject(new Error('down'))))
    const [alice, bob] = [await signIn('alice'), await signIn('bob')]
    expect((await post('messages/send', [{ handle: 'bob', clientId: 'c', text: '嗨' }], alice)).status).toBe(200)
    expect(signal).toHaveBeenCalledWith(bob.user.id, { type: 'request', handle: 'alice' })
    await Promise.all(waiting)
    const { items } = (await (await post('messages/conversations', ['requests'], bob)).json()) as { items: ConversationView[] }
    expect(items).toHaveLength(1)
    await post('session/end-all', [], bob)
    expect(close).toHaveBeenCalledWith(bob.user.id)
    log.mockRestore()
  })
})
