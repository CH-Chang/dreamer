import type { Gateway } from '@dreamer/core'
import { expect, it } from 'vitest'
import { createHarness } from './harness'

type Reads = { [G in keyof Gateway]: Partial<Record<keyof Gateway[G], unknown[]>> }

it('shows no email or user id of another person in any answer', async () => {
  const { post, signIn, call, createDream, begin, store } = createHarness()
  const alice = await signIn('alice')
  const bob = await signIn('bob')
  await store.users.get(alice.user.id).then((user) =>
    store.commit([{ type: 'save', collection: 'users', entity: { ...user!, name: user!.email } }]),
  )
  const open = await createDream(alice, 'public')
  const hidden = await createDream(alice, 'private')
  const artwork = await begin(alice, open.id)
  await call('artworks/finish', [artwork.id, 'drive://file-1'], alice)
  await call('dreams/update', [open.id, { title: '新' }], alice)
  await call('categories/create', [{ name: '海' }], alice)
  const comment = { target_type: 'dream', target_id: open.id, content: '@alice @bob 你好' }
  const { id: commentId } = await call<{ id: string }>('comments/create', [comment], alice)
  await call('comments/create', [comment], bob)

  await call('social/follow', ['alice'], bob)
  await call('social/follow', ['bob'], alice)
  const { id: messageId } = await call<{ id: string }>('messages/send', [{ handle: 'bob', clientId: 'c1', text: '嗨' }], alice)

  const reads: Reads = {
    users: { author: ['alice'], isHandleFree: ['alice'], profile: [], listIdentities: [], exportData: [] },
    dreams: {
      feed: [],
      listPublic: ['alice'],
      get: [open.id],
      history: [open.id],
      listAll: [],
      listMonth: [2026, 12],
    },
    categories: { list: ['alice'] },
    artworks: { list: [open.id], listMine: [], usage: ['comic'] },
    comments: { list: [open.id] },
    rateLimits: { list: [], listSite: [] },
    models: { list: [] },
    social: { followers: ['bob'], following: ['bob'], friends: [], blocked: [], reports: [] },
    matching: { profile: [], today: [], chats: [], chat: ['c'], messages: ['c'] },
    messages: { conversations: ['open'], open: ['alice'], list: ['alice'], unread: [] },
  }
  const requests = Object.entries(reads).flatMap(([group, methods]) =>
    Object.entries(methods).map(([method, args]): [string, unknown[]] => [`${group}/${method}`, args]),
  )
  requests.push(
    ['dreams/get', [hidden.id]],
    ['dreams/update', [open.id, { title: 'x' }]],
    ['comments/update', [commentId, 'x']],
    ['artworks/finish', [artwork.id, 'drive://x']],
    ['artworks/restore', [artwork.id]],
    ['artworks/delete', [artwork.id]],
    ['users/update', [{ handle: 'alice' }]],
    ['messages/read', ['alice', messageId]],
    ['messages/unsend', [messageId]],
    ['users/deleteAccount', ['alice']],
  )
  const own = new Set(['users/profile', 'users/listIdentities', 'users/exportData'])
  for (const session of [bob, undefined]) {
    for (const [path, args] of requests) {
      const answer = await (await post(path, args, session)).text()
      expect(answer, path).not.toContain('alice@example.com')
      expect(answer, path).not.toContain(alice.user.id)
      if (!session || !own.has(path)) {
        expect(answer, path).not.toMatch(/\S@\S+\.\w/)
        expect(answer, path).not.toContain('consented_at')
      }
    }
  }
  expect(await (await post('dreams/feed', [])).json()).toMatchObject({
    items: [{ is_mine: false, author: { handle: 'alice', name: 'alice' }, artworks: [{ url: 'drive://file-1' }] }],
  })
})
