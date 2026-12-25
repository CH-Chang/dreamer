import { beforeEach, expect, it } from 'vitest'
import { ADMIN, google, OTHER, OWNER, rejects, setup, type Fixture } from './setup'

let fixture: Fixture
beforeEach(async () => {
  fixture = await setup()
})

const comment = (viewer: string, target_id: string, content: string, parent_id?: string) =>
  fixture.app.comments.create(viewer, { target_type: 'dream', target_id, content, parent_id })

it('exports everything of the viewer and nothing private of others', async () => {
  const { app, dream, open, secret, begin } = fixture
  await app.categories.create(OWNER, { name: '海' })
  await app.dreams.update(OWNER, open.id, { title: '新' })
  await begin()
  const foreign = await dream('public', '2026-08-03', OTHER)
  await comment(OWNER, foreign.id, '@other 你好')
  await comment(OTHER, open.id, '別人的留言')

  const data = await app.users.exportData(OWNER)
  expect(data.user).toMatchObject({ email: 'owner@example.com' })
  expect(data.dreams.map(({ id }) => id).sort()).toEqual([secret.id, open.id].sort())
  expect(data.categories).toHaveLength(1)
  expect(data.artworks).toHaveLength(1)
  expect(data.editLogs).toHaveLength(1)
  expect(data.comments).toMatchObject([{ content: '@other 你好' }])
  expect(JSON.stringify(data)).not.toMatch(/other@example\.com|user-other/)
  await rejects(app.users.exportData(null), 'unauthenticated')
})

it('deletes the account and what hangs on it', async () => {
  const { app, store, dream, open } = fixture
  const foreign = await dream('public', '2026-08-03', OTHER)
  await app.categories.create(OWNER, { name: '海' })
  await app.dreams.update(OWNER, open.id, { title: '新' })
  await comment(OTHER, open.id, '在被刪的夢境')
  const answered = await comment(OWNER, foreign.id, '有回覆')
  const reply = await comment(OTHER, foreign.id, '@owner 回覆', answered.id)
  await comment(OWNER, foreign.id, '自己的回覆', answered.id)
  const lonely = await comment(OWNER, foreign.id, '沒有回覆')
  await comment(OWNER, foreign.id, '回自己', lonely.id)

  await rejects(app.users.deleteAccount(null, 'owner'), 'unauthenticated')
  await rejects(app.users.deleteAccount(OWNER, 'other'), 'invalid')
  await app.users.deleteAccount(OWNER, '@Owner')

  expect(await store.users.get(OWNER)).toBeNull()
  expect(await store.dreams.keys()).toEqual([foreign.id])
  expect(JSON.stringify(await store.identities.find({ where: { user_id: OWNER } }))).not.toContain('owner@example.com')
  for (const collection of ['categories', 'editLogs'] as const) expect(await store[collection].count()).toBe(0)
  expect(await store.comments.count({ where: { user_id: OWNER } })).toBe(0)
  const comments = await app.comments.list(OTHER, foreign.id)
  expect(comments).toHaveLength(2)
  expect(comments).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: answered.id, author: null, content: '', mentions: [], is_mine: false }),
      expect.objectContaining({ id: reply.id, content: '@已離開的使用者 回覆', mentions: [] }),
    ]),
  )
  await app.comments.delete(OTHER, reply.id)
  expect(await app.comments.list(null, foreign.id)).toEqual([])

  await rejects(app.users.deleteAccount(OWNER, 'owner'), 'unauthenticated')
  await rejects(app.dreams.create(OWNER, { date: '2026-08-05', description: 'x' }), 'unauthenticated')
  await rejects(comment(OWNER, foreign.id, 'x'), 'unauthenticated')
})

it('keeps the used quota and limit for a person who signs up again', async () => {
  const { app, store, draw } = fixture
  await app.rateLimits.save(ADMIN, { type: 'comic', scope: 'owner', daily_limit: 2, monthly_limit: 2 })
  await app.artworks.finish(OWNER, await draw(), 'drive://a')
  await app.users.deleteAccount(OWNER, 'owner')
  expect(await store.artworks.find()).toEqual([])
  expect(await store.identities.find({ where: { user_id: OWNER } })).toMatchObject([
    { subject: expect.stringMatching(/^deleted:[0-9a-f]{64}$/), email: '' },
  ])

  const returned = await app.users.signIn(google('owner', { handle: 'moon', acceptedTerms: true }))
  expect(returned).toMatchObject({ id: OWNER, handle: 'moon', role: 'user', bio: '' })
  expect(await app.artworks.usage(OWNER, 'comic')).toEqual({ daily: 1, monthly: 1, daily_limit: 2, monthly_limit: 2 })
  expect(await app.users.listIdentities(OWNER)).toMatchObject([{ provider: 'google', email: 'owner@example.com' }])
})
