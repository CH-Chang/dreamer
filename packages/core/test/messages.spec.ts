import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Attachment, MessageInput } from '../src'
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
    const views = async () => Promise.all([OWNER, OTHER, ADMIN, null].map((viewer) => messages.canView(viewer, photo.url)))
    expect(await views()).toEqual([true, true, false, false])
    await messages.clear(OTHER, 'owner')
    expect(await views()).toEqual([true, false, false, false])
    await messages.unsend(OWNER, id)
    expect(await views()).toEqual([false, false, false, false])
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
    expect(await messages.canView(OTHER, photo.url)).toBe(false)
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
