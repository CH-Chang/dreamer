import { beforeEach, expect, it } from 'vitest'
import { ADMIN, OTHER, OWNER, rejects, setup, type Fixture } from './setup'

let fixture: Fixture
beforeEach(async () => {
  fixture = await setup()
})

const comment = (viewer: string | null, targetId = fixture.open.id, parent_id?: string) =>
  fixture.app.comments.create(viewer, { target_type: 'dream', target_id: targetId, content: '留言', parent_id })

it('follows the visibility of the dream', async () => {
  const { app, open, secret, begin } = fixture
  const hidden = await comment(OWNER, secret.id)
  const shown = await comment(OTHER)
  const artwork = await begin({ dreamId: secret.id })
  for (const viewer of [null, OTHER]) {
    await rejects(app.comments.list(viewer, secret.id), 'not-found')
    expect(await app.comments.list(viewer, open.id)).toEqual([{ ...shown, is_mine: viewer === OTHER }])
  }
  expect(await app.comments.list(OWNER, secret.id)).toEqual([hidden])
  await rejects(comment(null), 'unauthenticated')
  await rejects(comment(OTHER, secret.id), 'not-found')
  await rejects(
    app.comments.create(OTHER, { target_type: 'comic', target_id: artwork.id, content: 'x' }),
    'not-found',
  )
  await rejects(app.comments.update(OTHER, hidden.id, 'x'), 'not-found')
  await rejects(app.comments.delete(OTHER, hidden.id), 'not-found')
})

it('attaches an artwork comment to its dream and checks the kind', async () => {
  const { app, open, begin } = fixture
  const { id } = await begin()
  const input = { target_type: 'comic', target_id: id, content: 'x' } as const
  expect(await app.comments.create(OTHER, input)).toMatchObject({
    dream_id: open.id,
    is_mine: true,
    author: { handle: 'other' },
  })
  await rejects(app.comments.create(OTHER, { ...input, target_type: 'video' }), 'not-found')
  await rejects(app.comments.create(OTHER, { ...input, target_id: 'missing' }), 'not-found')
})

it('is edited only by its author', async () => {
  const { app } = fixture
  const { id } = await comment(OTHER)
  await rejects(app.comments.update(null, id, 'x'), 'unauthenticated')
  await rejects(app.comments.update(OWNER, id, 'x'), 'forbidden')
  await rejects(app.comments.update(OTHER, 'missing', 'x'), 'not-found')
  await rejects(app.comments.update(OTHER, id, ' '), 'invalid')
  expect(await app.comments.update(OTHER, id, '改')).toMatchObject({ content: '改', is_mine: true })
})

it('is deleted by its author or the dream owner, with replies', async () => {
  const { app, open } = fixture
  const root = await comment(OTHER)
  const reply = await comment(OWNER, open.id, root.id)
  const nested = await comment(ADMIN, open.id, reply.id)
  const kept = await comment(OTHER)
  expect(nested.parent_id).toBe(root.id)
  await rejects(app.comments.delete(null, root.id), 'unauthenticated')
  await rejects(app.comments.delete(ADMIN, root.id), 'forbidden')
  await rejects(app.comments.delete(OTHER, 'missing'), 'not-found')
  await app.comments.delete(OWNER, root.id)
  expect(await app.comments.list(null, open.id)).toEqual([{ ...kept, is_mine: false }])
  await app.comments.delete(OTHER, kept.id)
  expect(await app.comments.list(null, open.id)).toEqual([])
})

it('keeps a mention on its person when handles change', async () => {
  const { app, open } = fixture
  const input = { target_type: 'dream', target_id: open.id } as const
  const text = '@Other 與 @nobody 請看 a@owner.com，@owner'
  const created = await app.comments.create(OWNER, { ...input, content: text })
  expect(created.content).toBe('@other 與 @nobody 請看 a@owner.com，@owner')
  expect(created.mentions.map(({ handle }) => handle).sort()).toEqual(['other', 'owner'])

  await app.users.update(OTHER, { handle: 'moved' })
  await app.users.update(ADMIN, { handle: 'other' })
  const [shown] = await app.comments.list(null, open.id)
  expect(shown.content).toBe('@moved 與 @nobody 請看 a@owner.com，@owner')
})

it('rejects a reply to a comment elsewhere', async () => {
  const { secret, open } = fixture
  const elsewhere = await comment(OWNER, secret.id)
  await rejects(comment(OTHER, open.id, elsewhere.id), 'invalid')
  await rejects(comment(OTHER, open.id, 'missing'), 'invalid')
})
