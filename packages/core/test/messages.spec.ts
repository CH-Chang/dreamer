import { beforeEach, describe, expect, it, vi } from 'vitest'
import { remove, save, type Attachment, type MessageInput } from '../src'
import { ADMIN, google, OTHER, OWNER, rejects, setup, type Fixture } from './setup'

let fixture: Fixture
let messages: Fixture['app']['messages']
let sequence = 0
beforeEach(async () => {
  fixture = await setup()
  messages = fixture.app.messages
})

const handleOf: Record<string, string> = { [OWNER]: 'owner', [OTHER]: 'other', [ADMIN]: 'keeper' }
const send = (from: string, to: string, fields: Partial<MessageInput> = {}) =>
  messages.send(from, { handle: handleOf[to], clientId: `c${++sequence}`, text: '嗨', ...fields })
const befriend = async () => {
  await fixture.app.social.follow(OWNER, 'other')
  await fixture.app.social.follow(OTHER, 'owner')
  fixture.signals.length = 0
}
const texts = async (viewer: string, handle: string) => (await messages.list(viewer, handle)).items.map(({ text }) => text)
const photo: Attachment = { kind: 'image', url: 'drive://photo', name: '月.jpg', size: 1, width: 4, height: 3 }
const upload = (userId: string, size = 1_000, kind: Attachment['kind'] = 'image') =>
  fixture.attachments.set(`${userId} drive://photo`, { kind, size })

describe('friends', () => {
  beforeEach(befriend)

  it('write to each other and see what was read', async () => {
    const { signals } = fixture
    expect(await messages.open(OWNER, 'other')).toMatchObject({ state: 'new', last: null, updated_at: '' })
    expect(await fixture.store.conversations.count()).toBe(0)
    const first = await send(OWNER, OTHER, { text: ' 一 ' })
    const second = await send(OWNER, OTHER, { text: '二' })
    expect(await messages.unread(OTHER)).toEqual({ open: 1, requests: 0, matches: 0 })
    expect((await messages.conversations(OTHER, 'open')).items).toMatchObject([
      { person: { handle: 'owner', follows: true }, state: 'open', unread: 2, last: { text: '二', is_mine: false } },
    ])
    expect(await texts(OTHER, 'owner')).toEqual(['二', '一'])

    signals.length = 0
    await messages.read(OTHER, 'owner', first.id)
    expect(await messages.open(OTHER, 'owner')).toMatchObject({ unread: 1 })
    expect(await messages.open(OWNER, 'other')).toMatchObject({ readUpTo: first.id, unread: 0 })
    await messages.read(OTHER, 'owner', second.id)
    await messages.read(OTHER, 'owner', first.id)
    expect(await messages.open(OWNER, 'other')).toMatchObject({ readUpTo: second.id })
    expect(await messages.unread(OTHER)).toEqual({ open: 0, requests: 0, matches: 0 })
    expect(signals).toEqual([
      { to: OWNER, type: 'read', handle: 'other' },
      { to: OWNER, type: 'read', handle: 'other' },
    ])
  })

  it('lose nothing when many messages are sent at once', async () => {
    const sent = await Promise.all([1, 2, 3].flatMap(() => [send(OWNER, OTHER), send(OTHER, OWNER)]))
    expect(new Set(sent.map(({ created_at }) => created_at)).size).toBe(6)
    expect((await messages.list(OWNER, 'other')).items).toHaveLength(6)
    expect(await messages.open(OWNER, 'other')).toMatchObject({ unread: 3 })
    expect(await messages.open(OTHER, 'owner')).toMatchObject({ unread: 3 })
  })

  it('send a repeated message only once', async () => {
    const input = { clientId: 'same' }
    const answers = await Promise.all([send(OWNER, OTHER, input), send(OWNER, OTHER, input), send(OWNER, OTHER, input)])
    answers.push(await send(OWNER, OTHER, input))
    expect(new Set(answers.map(({ id }) => id)).size).toBe(1)
    expect(await messages.open(OTHER, 'owner')).toMatchObject({ unread: 1 })
    expect(fixture.signals).toHaveLength(1)
  })

  it('share only files uploaded for this and only with each other', async () => {
    const input = { text: '', attachment: photo }
    await rejects(send(OWNER, OTHER, input), 'invalid')
    upload(OTHER)
    await rejects(send(OWNER, OTHER, input), 'invalid')
    upload(OWNER, 21 * 1024 ** 2)
    await rejects(send(OWNER, OTHER, input), 'invalid')
    upload(OWNER, 1_000, 'video')
    await rejects(send(OWNER, OTHER, input), 'invalid')
    upload(OWNER)
    const { id, attachment } = await send(OWNER, OTHER, input)
    expect(attachment).toEqual({ ...photo, size: 1_000 })
    const views = async () => Promise.all([OWNER, OTHER, ADMIN, null].map((viewer) => messages.accessTo(viewer, photo.url)))
    expect(await views()).toEqual(['always', 'always', null, null])
    await messages.clear(OTHER, 'owner')
    expect(await views()).toEqual(['always', null, null, null])
    await messages.unsend(OWNER, id)
    expect(await views()).toEqual([null, null, null, null])
  })

  it('unsend for both', async () => {
    const { signals } = fixture
    const first = await send(OWNER, OTHER, { text: '一' })
    await messages.read(OTHER, 'owner', first.id)
    const second = await send(OWNER, OTHER, { text: '二' })
    signals.length = 0
    await rejects(messages.unsend(OTHER, second.id), 'not-found')
    await rejects(messages.unsend(ADMIN, second.id), 'not-found')
    await Promise.allSettled([messages.unsend(OWNER, second.id), messages.unsend(OWNER, second.id)])
    expect(signals).toEqual([{ to: OTHER, type: 'unsend', handle: 'owner' }])
    expect(await messages.open(OTHER, 'owner')).toMatchObject({ unread: 0, last: { id: first.id } })
    await messages.unsend(OWNER, first.id)
    expect(await messages.open(OWNER, 'other')).toMatchObject({ readUpTo: null, last: null, state: 'open' })
    expect((await messages.conversations(OWNER, 'open')).items).toEqual([])
  })

  it('clear a conversation for oneself until the next message', async () => {
    await send(OWNER, OTHER, { text: '舊' })
    await messages.clear(OTHER, 'owner')
    expect([await texts(OTHER, 'owner'), await texts(OWNER, 'other')]).toEqual([[], ['舊']])
    expect((await messages.conversations(OTHER, 'open')).items).toEqual([])
    await send(OWNER, OTHER, { text: '新' })
    expect(await texts(OTHER, 'owner')).toEqual(['新'])
    expect(await messages.unread(OTHER)).toEqual({ open: 1, requests: 0, matches: 0 })
  })

  it('page through a long conversation', async () => {
    for (let index = 0; index < 32; index++) await send(OWNER, OTHER, { text: String(index) })
    const first = await messages.list(OTHER, 'owner')
    const second = await messages.list(OTHER, 'owner', first.nextCursor)
    expect([...first.items, ...second.items].map(({ text }) => Number(text))).toEqual(Array.from({ length: 32 }, (_, index) => 31 - index))
    expect(second.nextCursor).toBeNull()
  })
})

describe('strangers', () => {
  it('may write one text until the other accepts', async () => {
    const { signals } = fixture
    upload(OWNER)
    await rejects(send(OWNER, OTHER, { attachment: photo }), 'invalid')
    const answers = await Promise.allSettled([send(OWNER, OTHER), send(OWNER, OTHER), send(OWNER, OTHER)])
    expect(answers.filter(({ status }) => status === 'fulfilled')).toHaveLength(1)
    expect(await messages.unread(OTHER)).toEqual({ open: 0, requests: 1, matches: 0 })
    expect(await messages.open(OWNER, 'other')).toMatchObject({ state: 'requested' })
    const [request] = (await messages.conversations(OTHER, 'requests')).items
    expect(request).toMatchObject({ state: 'request', unread: 1 })
    await messages.read(OTHER, 'owner', request.last!.id)
    expect(await messages.open(OWNER, 'other')).toMatchObject({ readUpTo: null })
    await rejects(messages.accept(OWNER, 'other'), 'conflict')

    expect(await messages.accept(OTHER, 'owner')).toMatchObject({ state: 'open' })
    await messages.accept(OTHER, 'owner')
    expect(await messages.open(OWNER, 'other')).toMatchObject({ state: 'open', readUpTo: request.last!.id })
    expect((await messages.conversations(OTHER, 'requests')).items).toEqual([])
    await send(OWNER, OTHER, { attachment: photo })
    expect(signals.map(({ to, type }) => [to, type])).toEqual([
      [OTHER, 'request'],
      [OWNER, 'request'],
      [OTHER, 'message'],
    ])
  })

  it('open the conversation by replying or by becoming friends', async () => {
    await send(OWNER, OTHER)
    await send(OTHER, OWNER)
    await send(OWNER, OTHER)
    await send(OWNER, ADMIN)
    await fixture.app.social.follow(OWNER, 'keeper')
    await fixture.app.social.follow(ADMIN, 'owner')
    expect(await messages.open(OWNER, 'keeper')).toMatchObject({ state: 'open' })
    expect((await messages.conversations(ADMIN, 'open')).items).toHaveLength(1)
  })

  it('never learn that they were declined', async () => {
    const { signals } = fixture
    const { id } = await send(OWNER, OTHER)
    signals.length = 0
    await messages.decline(OTHER, 'owner')
    expect(await messages.open(OWNER, 'other')).toMatchObject({ state: 'requested', last: { id } })
    expect(await messages.open(OTHER, 'owner')).toMatchObject({ state: 'new', last: null })
    await messages.unsend(OWNER, id)
    await send(OWNER, OTHER)
    expect(await messages.open(OWNER, 'other')).toMatchObject({ state: 'requested' })
    expect(await messages.unread(OTHER)).toEqual({ open: 0, requests: 0, matches: 0 })
    expect(await texts(OTHER, 'owner')).toEqual([])
    expect(signals).toEqual([])
    await send(OTHER, OWNER, { text: '還是聊聊' })
    expect(await messages.open(OWNER, 'other')).toMatchObject({ state: 'open' })
  })

  it('stays when it was cleared here and is taken back on another device', async () => {
    const { id } = await send(OWNER, OTHER)
    await messages.clear(OWNER, 'other')
    await rejects(messages.unsend(OWNER, id), 'not-found')
    expect(await messages.open(OTHER, 'owner')).toMatchObject({ state: 'request', last: { id } })
    await messages.accept(OTHER, 'owner')
    await send(OWNER, OTHER)
  })

  it('can only be written to a few times a day', async () => {
    const { app } = fixture
    for (let index = 0; index < 21; index++) {
      await app.users.signIn(google(`new${index}`, { handle: `new${index}`, acceptedTerms: true }))
    }
    const write = (index: number) => messages.send(OWNER, { handle: `new${index}`, clientId: `n${index}`, text: '嗨' })
    for (let index = 0; index < 20; index++) await write(index)
    await rejects(write(20), 'quota')
  })
})

describe('a block', () => {
  it('closes the conversation for both and keeps what was written', async () => {
    await befriend()
    await send(OWNER, OTHER)
    fixture.signals.length = 0
    await fixture.app.social.block(OTHER, 'owner')
    for (const [viewer, other] of [[OWNER, OTHER], [OTHER, OWNER]]) {
      await rejects(send(viewer, other), 'conflict')
      expect(await messages.open(viewer, handleOf[other])).toMatchObject({ state: 'closed' })
      expect(await texts(viewer, handleOf[other])).toEqual(['嗨'])
    }
    expect((await messages.open(OWNER, 'other')).person.blocked).toBe(false)
    expect(fixture.signals).toEqual([])
    await fixture.app.social.unblock(OTHER, 'owner')
    await send(OWNER, OTHER)
  })

  it('removes a request and looks like a missing person to a stranger', async () => {
    await send(OWNER, OTHER)
    await fixture.app.social.block(OTHER, 'owner')
    expect((await messages.conversations(OTHER, 'requests')).items).toEqual([])
    await rejects(messages.accept(OTHER, 'owner'), 'conflict')
    await fixture.app.social.block(ADMIN, 'owner')
    await rejects(messages.open(OWNER, 'keeper'), 'not-found')
    await rejects(send(OWNER, ADMIN), 'conflict')
  })

  it('wins against a message or an acceptance at the same moment', async () => {
    await Promise.allSettled([send(OWNER, OTHER), fixture.app.social.block(OTHER, 'owner'), send(OWNER, OTHER)])
    await send(OWNER, ADMIN)
    await Promise.allSettled([messages.accept(ADMIN, 'owner'), fixture.app.social.block(ADMIN, 'owner')])
    const sides = await fixture.store.conversations.find()
    expect(sides).toHaveLength(4)
    expect(sides.every(({ is_blocked }) => is_blocked)).toBe(true)
    expect(await messages.unread(OTHER)).toEqual({ open: 0, requests: 0, matches: 0 })
    await rejects(send(OWNER, ADMIN), 'conflict')
  })
})

describe('a deleted account', () => {
  it('leaves the conversation to the other, closed and without files', async () => {
    const { app, store } = fixture
    await befriend()
    upload(OWNER)
    await send(OWNER, OTHER, { text: '再見', attachment: photo })
    await send(OTHER, OWNER, { text: '掰' })
    await send(OWNER, ADMIN)
    await messages.decline(ADMIN, 'owner')
    await app.users.deleteAccount(OWNER, 'owner')

    const { items } = await messages.conversations(OTHER, 'open')
    expect(items).toMatchObject([{ state: 'closed', person: { name: '已離開的使用者', follows: false }, unread: 1 }])
    const { handle } = items[0].person
    expect(await texts(OTHER, handle)).toEqual(['掰', '再見'])
    expect(JSON.stringify([items, await messages.list(OTHER, handle)])).not.toContain(OWNER)
    expect(await messages.accessTo(OTHER, photo.url)).toBeNull()
    await messages.read(OTHER, handle, items[0].last!.id)
    expect(await messages.unread(OTHER)).toEqual({ open: 0, requests: 0, matches: 0 })
    await rejects(messages.open(ADMIN, handle), 'not-found')
    await rejects(messages.send(OTHER, { handle, clientId: 'x', text: '在嗎' }), 'not-found')
    expect(await store.conversations.count()).toBe(1)

    const { id } = await app.users.signIn(google('owner', { handle: 'owner', acceptedTerms: true }))
    expect((await messages.conversations(id, 'open')).items).toEqual([])
    expect(await messages.open(OTHER, 'owner')).toMatchObject({ state: 'new' })
    await messages.clear(OTHER, handle)
    expect([await store.conversations.count(), await store.messages.count()]).toEqual([0, 0])
  })
})

describe('while an account is being deleted', () => {
  beforeEach(befriend)

  const during = (method: 'commit' | 'replace', act: () => Promise<unknown>) => {
    const { store } = fixture
    const original = store[method] as (...values: unknown[]) => Promise<never>
    vi.spyOn(store, method).mockImplementationOnce(async (...values: unknown[]) => {
      await act()
      return original(...values)
    })
  }
  const lastOf = async () => (await messages.conversations(OTHER, 'open')).items[0].last

  it('keeps what the other sends', async () => {
    await send(OWNER, OTHER, { text: '再見' })
    during('commit', () => send(OTHER, OWNER, { text: '等等' }))
    await fixture.app.users.deleteAccount(OWNER, 'owner')
    expect(await lastOf()).toMatchObject({ text: '等等' })
    expect(await fixture.store.messages.count()).toBe(2)
  })

  it('does not bring back what was unsent', async () => {
    await send(OWNER, OTHER, { text: '一' })
    const { id } = await send(OWNER, OTHER, { text: '二' })
    during('commit', () => messages.unsend(OWNER, id))
    await fixture.app.users.deleteAccount(OWNER, 'owner')
    expect(await lastOf()).toMatchObject({ text: '一' })
    expect(await fixture.store.messages.count()).toBe(1)
  })

  it('starts no conversation with someone who just left', async () => {
    await send(OWNER, OTHER)
    during('replace', () => fixture.app.users.deleteAccount(OWNER, 'owner'))
    await rejects(send(OTHER, OWNER), 'not-found')
    expect(await fixture.store.conversations.count()).toBe(1)
  })
})

describe('a photo seen once', () => {
  const MINUTE = 60_000
  const DAY = 24 * 60 * MINUTE

  beforeEach(async () => {
    await befriend()
    upload(OWNER)
  })

  const share = (fields: Partial<Attachment> = {}) =>
    send(OWNER, OTHER, { text: '', attachment: { ...photo, once: true, ...fields } })
  const pass = (ms: number) => (fixture.clock.now = new Date(Date.parse(fixture.clock.now) + ms).toISOString())
  const access = () => Promise.all([OWNER, OTHER, ADMIN, null].map((viewer) => messages.accessTo(viewer, photo.url)))
  const openOnce = (viewer: string | null, id: string, key: string = crypto.randomUUID()) => messages.openOnce(viewer, id, key)
  const nobody = [null, null, null, null]
  const receiver = [null, 'once', null, null]
  const states = async () =>
    Promise.all(
      ([[OWNER, 'other'], [OTHER, 'owner']] as const).map(
        async ([viewer, handle]) => (await messages.list(viewer, handle)).items[0].attachment?.once,
      ),
    )
  const during = (method: 'commit' | 'replace', act: () => Promise<unknown>) => {
    const { store } = fixture
    const original = store[method] as (...values: unknown[]) => Promise<never>
    vi.spyOn(store, method).mockImplementationOnce(async (...values: unknown[]) => {
      await act()
      return original(...values)
    })
  }

  it('never shows its url or name', async () => {
    const input = { clientId: 'same', text: '', attachment: { ...photo, once: true as const } }
    const sent = await send(OWNER, OTHER, input)
    expect(sent.attachment).toEqual({ kind: 'image', url: '', name: '', size: 1_000, once: 'waiting' })
    expect(await send(OWNER, OTHER, input)).toEqual(sent)
    for (const [viewer, handle] of [[OWNER, 'other'], [OTHER, 'owner']]) {
      const seen = [await messages.list(viewer, handle), await messages.conversations(viewer, 'open'), await fixture.app.users.exportData(viewer)]
      expect(JSON.stringify(seen)).not.toMatch(/drive:|月\.jpg/)
      expect(JSON.stringify(seen).match(/"once":"waiting"/g)).toHaveLength(3)
    }
  })

  it('has to be a photo in an open conversation', async () => {
    for (const kind of ['video', 'audio'] as const) {
      upload(OWNER, 1_000, kind)
      await rejects(share({ kind }), 'invalid')
    }
    upload(OWNER)
    await rejects(send(OWNER, ADMIN, { attachment: { ...photo, once: true } }), 'invalid')
  })

  it('opens for one of two at once and counts as read', async () => {
    const { id } = await share()
    fixture.signals.length = 0
    const results = await Promise.allSettled([openOnce(OTHER, id), openOnce(OTHER, id)])
    expect(results).toMatchObject([
      { status: 'fulfilled', value: { url: photo.url } },
      { status: 'rejected', reason: { code: 'conflict', reason: 'opened' } },
    ])
    expect(fixture.signals).toEqual([{ to: OWNER, type: 'read', handle: 'other' }])
    expect(await messages.open(OTHER, 'owner')).toMatchObject({ unread: 0 })
    expect(await messages.open(OWNER, 'other')).toMatchObject({ readUpTo: id })
    expect(await states()).toEqual(['opened', 'opened'])
  })

  it('gives its url again to the key that opened it, for 60 seconds', async () => {
    const { id } = await share()
    const key = crypto.randomUUID()
    const answers = await Promise.all([openOnce(OTHER, id, key), openOnce(OTHER, id, key)])
    expect(answers).toEqual([{ url: photo.url }, { url: photo.url }])
    const saved = await fixture.store.messages.get(id)
    expect(JSON.stringify(saved)).not.toContain(key)
    fixture.signals.length = 0
    pass(MINUTE - 1)
    expect(await openOnce(OTHER, id, key)).toEqual({ url: photo.url })
    await expect(openOnce(OTHER, id)).rejects.toMatchObject({ reason: 'opened' })
    await expect(openOnce(OTHER, id, saved!.opened_by)).rejects.toMatchObject({ reason: 'opened' })
    for (const viewer of [OWNER, ADMIN]) await rejects(openOnce(viewer, id, key), 'not-found')
    expect([fixture.signals, await fixture.store.messages.get(id)]).toEqual([[], saved])
    await fixture.app.social.block(OWNER, 'other')
    await rejects(openOnce(OTHER, id, key), 'not-found')
    await fixture.app.social.unblock(OWNER, 'other')
    pass(1)
    await expect(openOnce(OTHER, id, key)).rejects.toMatchObject({ reason: 'opened' })
  })

  it('needs a key that cannot be guessed', async () => {
    const { id } = await share()
    for (const key of ['', 'short', 'x'.repeat(65), undefined as never]) await rejects(messages.openOnce(OTHER, id, key), 'invalid')
    expect(await states()).toEqual(['waiting', 'waiting'])
  })

  it('opens after it was read, and the sender still hears of it', async () => {
    const { id } = await share()
    await messages.read(OTHER, 'owner', id)
    fixture.signals.length = 0
    expect(await openOnce(OTHER, id)).toEqual({ url: photo.url })
    expect(fixture.signals).toEqual([{ to: OWNER, type: 'read', handle: 'other' }])
  })

  it('can be read by the receiver for 60 seconds and by nobody else', async () => {
    const { id } = await share()
    expect(await access()).toEqual(nobody)
    for (const viewer of [OWNER, ADMIN]) await rejects(openOnce(viewer, id), 'not-found')
    await rejects(openOnce(null, id), 'unauthenticated')
    await rejects(openOnce(OTHER, 'missing'), 'not-found')
    expect(await access()).toEqual(nobody)
    await openOnce(OTHER, id)
    expect(await access()).toEqual(receiver)
    pass(MINUTE - 1)
    expect(await access()).toEqual(receiver)
    pass(1)
    expect(await access()).toEqual(nobody)
    await expect(openOnce(OTHER, id)).rejects.toMatchObject({ reason: 'opened' })
  })

  it('refuses to open an ordinary photo', async () => {
    const { id } = await send(OWNER, OTHER, { attachment: photo })
    await rejects(openOnce(OTHER, id), 'not-found')
  })

  it('expires after 14 days', async () => {
    const { id } = await share()
    pass(14 * DAY - 1)
    expect([await states(), await messages.spentPhotos(OWNER)]).toEqual([['waiting', 'waiting'], []])
    pass(1)
    expect(await states()).toEqual(['expired', 'expired'])
    await expect(openOnce(OTHER, id)).rejects.toMatchObject({ code: 'conflict', reason: 'expired' })
    expect(await access()).toEqual(nobody)
    expect(await messages.spentPhotos(OWNER)).toEqual([{ id, url: photo.url }])
  })

  it('is handed to its sender for deleting once nobody reads it any more', async () => {
    const { id } = await share()
    await messages.forgetPhotos(OWNER, [id])
    await openOnce(OTHER, id)
    await messages.forgetPhotos(OWNER, [id])
    expect([await messages.spentPhotos(OWNER), await access()]).toEqual([[], receiver])
    pass(MINUTE)
    expect(await messages.spentPhotos(OWNER)).toEqual([{ id, url: photo.url }])
    expect(await messages.spentPhotos(OTHER)).toEqual([])
    await messages.forgetPhotos(OTHER, [id])
    expect(await messages.spentPhotos(OWNER)).toHaveLength(1)
    await messages.forgetPhotos(OWNER, [id, 'missing'])
    expect(await messages.spentPhotos(OWNER)).toEqual([])
    expect((await fixture.store.messages.get(id))?.url).toBe('')
    expect(await states()).toEqual(['opened', 'opened'])
    await rejects(messages.spentPhotos(null), 'unauthenticated')
    await rejects(messages.forgetPhotos(null, [id]), 'unauthenticated')
  })

  it('is not forgotten while its file is there or cannot be checked', async () => {
    const { files } = fixture
    const { id } = await share()
    await openOnce(OTHER, id)
    pass(MINUTE)
    const spent = [{ id, url: photo.url }]
    files.add(photo.url)
    await messages.forgetPhotos(OWNER, [id])
    expect(await messages.spentPhotos(OWNER)).toEqual(spent)
    files.delete(photo.url)
    for (const answer of [async () => true, async () => Promise.reject(new Error('down'))]) {
      vi.spyOn(files, 'has').mockImplementationOnce(() => false).mockImplementationOnce(answer as never)
      await messages.forgetPhotos(OWNER, [id])
      expect(await messages.spentPhotos(OWNER)).toEqual(spent)
    }
    await messages.forgetPhotos(OWNER, [id])
    expect(await messages.spentPhotos(OWNER)).toEqual([])
  })

  it('keeps a file that another message uses', async () => {
    const { id } = await share()
    await openOnce(OTHER, id)
    pass(MINUTE)
    const other = { ...(await fixture.store.messages.get(id))!, id: 'other', user_id: OTHER, client_id: '', once: false }
    await fixture.store.commit([save('messages', other)])
    expect(await messages.spentPhotos(OWNER)).toEqual([])
    await fixture.store.commit([remove('messages', 'other')])
    expect(await messages.spentPhotos(OWNER)).toEqual([{ id, url: photo.url }])
  })

  it('hands over the newest 20', async () => {
    for (let index = 0; index < 21; index++) {
      fixture.attachments.set(`${OWNER} drive://${index}`, { kind: 'image', size: 1 })
      await share({ url: `drive://${index}` })
    }
    pass(14 * DAY + MINUTE)
    const photos = await messages.spentPhotos(OWNER)
    expect(photos.map(({ url }) => url)).toEqual(Array.from({ length: 20 }, (_, index) => `drive://${20 - index}`))
    await messages.forgetPhotos(OWNER, photos.map(({ id }) => id))
    expect(await messages.spentPhotos(OWNER)).toHaveLength(1)
  })

  it('closes at once when it is unsent, and its file can still be deleted', async () => {
    for (const isOpened of [false, true]) {
      const { id } = await share()
      if (isOpened) await openOnce(OTHER, id)
      await messages.unsend(OWNER, id)
      expect(await access()).toEqual(nobody)
      await rejects(openOnce(OTHER, id), 'not-found')
      expect([await texts(OWNER, 'other'), await texts(OTHER, 'owner')]).toEqual([[], []])
      expect(JSON.stringify(await fixture.app.users.exportData(OWNER))).not.toContain(id)
      expect(await messages.spentPhotos(OWNER)).toEqual([{ id, url: photo.url }])
      await messages.forgetPhotos(OWNER, [id])
      expect(await fixture.store.messages.count()).toBe(0)
    }
  })

  it('does not open while it is being unsent', async () => {
    const { id } = await share()
    during('replace', () => messages.unsend(OWNER, id))
    await rejects(openOnce(OTHER, id), 'not-found')
    expect(await access()).toEqual(nobody)
  })

  it('stays closed in a blocked or cleared conversation', async () => {
    const { social } = fixture.app
    const { id } = await share()
    for (const [viewer, handle] of [[OWNER, 'other'], [OTHER, 'owner']]) {
      await social.block(viewer, handle)
      await rejects(openOnce(OTHER, id), 'not-found')
      await social.unblock(viewer, handle)
    }
    during('replace', () => social.block(OTHER, 'owner'))
    await rejects(openOnce(OTHER, id), 'not-found')
    await social.unblock(OTHER, 'owner')

    await openOnce(OTHER, id)
    await social.block(OWNER, 'other')
    expect(await access()).toEqual(nobody)
    await social.unblock(OWNER, 'other')
    expect(await access()).toEqual(receiver)
    await messages.clear(OTHER, 'owner')
    expect(await access()).toEqual(nobody)

    const { id: next } = await share()
    await messages.clear(OTHER, 'owner')
    await rejects(openOnce(OTHER, next), 'not-found')
  })

  it('closes when the sender deletes the account, also at the same moment', async () => {
    const leave = () => fixture.app.users.deleteAccount(OWNER, 'owner')
    const { id } = await share()
    during('replace', leave)
    await rejects(openOnce(OTHER, id), 'not-found')
    const [{ person }] = (await messages.conversations(OTHER, 'open')).items
    expect((await messages.list(OTHER, person.handle)).items).toMatchObject([{ attachment: { url: '', once: 'expired' } }])
    expect(await access()).toEqual(nobody)
  })

  it('closes when it was opened while the sender was leaving', async () => {
    const { id } = await share()
    during('commit', () => openOnce(OTHER, id))
    await fixture.app.users.deleteAccount(OWNER, 'owner')
    expect(await fixture.store.messages.get(id)).toMatchObject({ user_id: '', opened_at: fixture.clock.now })
    expect(await access()).toEqual(nobody)
  })

  it('leaves nothing unsent behind with the account', async () => {
    const { id } = await share()
    await messages.unsend(OWNER, id)
    await fixture.app.users.deleteAccount(OWNER, 'owner')
    expect(await fixture.store.messages.count()).toBe(0)
  })

  it('stays with its sender for deleting when the conversation goes away', async () => {
    const { id } = await share()
    await messages.clear(OWNER, 'other')
    await fixture.app.users.deleteAccount(OTHER, 'other')
    expect(await messages.spentPhotos(OWNER)).toEqual([{ id, url: photo.url }])
  })

  it('stays with its sender when a conversation with someone who left is cleared', async () => {
    const { id } = await share()
    await fixture.app.users.deleteAccount(OTHER, 'other')
    const [{ person }] = (await messages.conversations(OWNER, 'open')).items
    await messages.clear(OWNER, person.handle)
    expect(await messages.spentPhotos(OWNER)).toEqual([{ id, url: photo.url }])
  })

  it('is reported without its url', async () => {
    const { social } = fixture.app
    const { id } = await share()
    await openOnce(OTHER, id)
    await social.report(OTHER, { type: 'message', target: id, reason: 'sexual', note: '' })
    const { items } = await social.reports(ADMIN)
    expect(items).toMatchObject([{ message: { attachment: { kind: 'image', url: '', name: '', once: true } } }])
    expect(JSON.stringify([items, await fixture.store.reports.find()])).not.toContain('drive:')
  })
})

it('exports what one can see', async () => {
  const { app } = fixture
  await befriend()
  await send(OWNER, OTHER, { text: '舊' })
  await messages.clear(OWNER, 'other')
  await send(OTHER, OWNER, { text: '新' })
  await app.social.block(OWNER, 'keeper')
  const data = await app.users.exportData(OWNER)
  expect(data).toMatchObject({
    following: [{ handle: 'other' }],
    blocked: [{ handle: 'keeper' }],
    conversations: [{ person: { handle: 'other' }, messages: [{ text: '新', is_mine: false }] }],
  })
  expect(JSON.stringify(data)).not.toMatch(/user-other|user-keeper/)
})

it('refuses visitors, oneself, empty and long texts', async () => {
  await rejects(messages.conversations(null, 'open'), 'unauthenticated')
  await rejects(messages.unread(null), 'unauthenticated')
  await rejects(messages.send(null as never, { handle: 'other', clientId: 'x', text: '嗨' }), 'unauthenticated')
  await rejects(send(OWNER, OWNER), 'invalid')
  await rejects(send(OWNER, OTHER, { text: '  ' }), 'invalid')
  await rejects(send(OWNER, OTHER, { text: 'x'.repeat(2_001) }), 'invalid')
  await rejects(messages.open(OWNER, 'nobody'), 'not-found')
})
