import type { ConversationView, MessageView } from '@dreamer/core'
import { describe, expect, it, vi } from 'vitest'
import { createHarness, sign, type Session } from './harness'

async function withFriends(overrides: Parameters<typeof createHarness>[0] = {}) {
  const harness = createHarness(overrides)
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

describe('a photo seen once', () => {
  const minute = 60_000

  async function withPhoto() {
    const clock = { now: Date.now() }
    const harness = await withFriends({ now: () => new Date(clock.now) })
    const { get, post, send, alice, file, upstream } = harness
    file.mimeType = 'image/jpeg'
    upstream.respond = ({ url }) => {
      if (url.includes('thumbnailLink')) {
        return Response.json({ mimeType: file.mimeType, thumbnailLink: 'https://lh3.googleusercontent.com/x=s220' })
      }
      if (url.includes('fields=')) return Response.json(file)
      return new Response('photo', {
        status: url.includes('alt=media') ? 206 : 200,
        headers: { 'Content-Type': file.mimeType, 'Content-Range': 'bytes 0-4/5' },
      })
    }
    const attachment = { kind: 'image', url: 'drive://photo', name: '月.jpg', size: 1, once: true }
    const { id } = (await (await send(alice, 'bob', { attachment })).json()) as MessageView
    const open = (session?: Session, key: string = crypto.randomUUID()) => post('messages/openOnce', [id, key], session)
    const read = (session?: Session, path = 'media/photo', headers = {}) => get(path, session, headers)
    return { ...harness, clock, attachment, id, open, read }
  }
  const paths = ['media/photo', 'media/photo?size=thumb']

  it('is served to the receiver for 60 seconds after opening, and never kept', async () => {
    const { open, read, signIn, alice, bob, clock, calls } = await withPhoto()
    const eve = await signIn('eve')
    const expectRefused = async (sessions: (Session | undefined)[]) => {
      const before = calls.length
      for (const path of paths) {
        for (const session of sessions) {
          const response = await read(session, path, { Range: 'bytes=0-4' })
          expect([response.status, response.headers.get('cache-control')]).toEqual([404, 'no-store'])
        }
      }
      expect(calls).toHaveLength(before)
    }
    await expectRefused([undefined, alice, bob, eve])
    for (const [session, status] of [[undefined, 401], [alice, 404], [eve, 404]] as const) {
      expect((await open(session)).status).toBe(status)
    }
    const opened = await open(bob)
    expect([opened.headers.get('cache-control'), await opened.json()]).toEqual(['no-store', { url: 'drive://photo' }])
    clock.now += minute - 1
    for (const path of paths) {
      const response = await read(bob, path, { Range: 'bytes=0-4' })
      expect([await response.text(), response.headers.get('cache-control')]).toEqual(['photo', 'no-store'])
      if (path === paths[0]) expect([response.status, response.headers.get('content-range')]).toEqual([206, 'bytes 0-4/5'])
    }
    await expectRefused([undefined, alice, eve])
    clock.now += 1
    await expectRefused([undefined, alice, bob, eve])
    const again = await open(bob)
    expect([again.status, await again.json()]).toEqual([409, expect.objectContaining({ reason: 'opened' })])
  })

  it('is forgotten only when Drive has no such file for the server either', async () => {
    const { open, call, alice, bob, clock, id, upstream } = await withPhoto()
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await open(bob)
    clock.now += minute
    const spent = () => call('messages/spentPhotos', [], alice)
    for (const status of [200, 401, 403, 429, 500]) {
      upstream.respond = () => new Response('{}', { status })
      await call('messages/forgetPhotos', [[id]], alice)
      expect(await spent(), String(status)).toEqual([{ id, url: 'drive://photo' }])
    }
    upstream.respond = () => new Response('', { status: 404 })
    await call('messages/forgetPhotos', [[id]], alice)
    expect(await spent()).toEqual([])
    log.mockRestore()
  })

  it('opens for one of two requests at once', async () => {
    const { open, bob } = await withPhoto()
    const answers = await Promise.all([open(bob), open(bob)])
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409])
  })

  it('is validated', async () => {
    const { send, post, alice, attachment } = await withPhoto()
    for (const fields of [{ once: false }, { once: 'yes' }]) {
      expect((await send(alice, 'bob', { attachment: { ...attachment, ...fields } })).status).toBe(400)
    }
    expect((await post('messages/forgetPhotos', [Array(21).fill('x')], alice)).status).toBe(400)
    expect((await post('messages/spentPhotos', [])).status).toBe(401)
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
