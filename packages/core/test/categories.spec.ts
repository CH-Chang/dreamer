import { beforeEach, expect, it } from 'vitest'
import { OTHER, OWNER, rejects, setup, type Fixture } from './setup'

let fixture: Fixture
beforeEach(async () => {
  fixture = await setup()
})

it('shows others only the categories of public dreams', async () => {
  const { app, open, secret } = fixture
  const shown = await app.categories.create(OWNER, { name: '飛行' })
  const hidden = await app.categories.create(OWNER, { name: '祕密' })
  const unused = await app.categories.create(OWNER, { name: '沒用過' })
  await app.dreams.update(OWNER, open.id, { tags: [shown.id] })
  await app.dreams.update(OWNER, secret.id, { tags: [shown.id, hidden.id] })
  for (const viewer of [null, OTHER]) expect(await app.categories.list(viewer, 'Owner')).toEqual([shown])
  expect(await app.categories.list(OWNER, 'owner')).toEqual([shown, hidden, unused])
  expect(await app.categories.list(OWNER)).toEqual([shown, hidden, unused])
  await app.dreams.update(OWNER, open.id, { visibility: 'private' })
  expect(await app.categories.list(null, 'owner')).toEqual([])
  expect(await app.categories.list(OTHER)).toEqual([])
  expect(await app.categories.list(null)).toEqual([])
  expect(await app.categories.list(OWNER, 'nobody')).toEqual([])
})

it('lets only the owner write', async () => {
  const { app, store } = fixture
  const { id } = await app.categories.create(OWNER, { name: '飛行' })
  await rejects(app.categories.create(null, { name: 'x' }), 'unauthenticated')
  for (const [viewer, target, code] of [
    [null, id, 'unauthenticated'],
    [OTHER, id, 'forbidden'],
    [OWNER, 'missing', 'not-found'],
  ] as const) {
    await rejects(app.categories.update(viewer, target, { name: 'x' }), code)
    await rejects(app.categories.delete(viewer, target), code)
  }
  const other = await app.categories.create(OTHER, { name: 'x', user_id: OWNER } as { name: string })
  expect(await store.categories.get(other.id)).toMatchObject({ user_id: OTHER })
})

it('appends new categories and sorts by the chosen order', async () => {
  const { app } = fixture
  const first = await app.categories.create(OWNER, { name: '一' })
  const second = await app.categories.create(OWNER, { name: '二' })
  expect([first.sort_order, second.sort_order]).toEqual([1, 2])
  await app.categories.update(OWNER, first.id, { sort_order: 3 })
  expect((await app.categories.list(OWNER)).map(({ name }) => name)).toEqual(['二', '一'])
})

it('rejects invalid values', async () => {
  const { app } = fixture
  await rejects(app.categories.create(OWNER, { name: ' ' }), 'invalid')
  const { id } = await app.categories.create(OWNER, { name: '一' })
  await rejects(app.categories.update(OWNER, id, { name: '' }), 'invalid')
  await rejects(app.categories.update(OWNER, id, { sort_order: NaN }), 'invalid')
})

it('drops a deleted category from the dreams of its owner only', async () => {
  const { app, open, dream } = fixture
  const { id } = await app.categories.create(OWNER, { name: '一' })
  await app.dreams.update(OWNER, open.id, { tags: [id, 'kept'] })
  const foreign = await dream('public', '2026-08-04', OTHER)
  await app.dreams.update(OTHER, foreign.id, { tags: [id] })
  await app.categories.delete(OWNER, id)
  expect(await app.categories.list(OWNER)).toEqual([])
  expect((await app.dreams.get(OWNER, open.id)).tags).toEqual(['kept'])
  expect((await app.dreams.get(OTHER, foreign.id)).tags).toEqual([id])
})
