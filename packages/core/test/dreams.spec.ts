import { beforeEach, describe, expect, it, vi } from 'vitest'
import { save } from '../src'
import { OTHER, OWNER, rejects, setup, type Fixture } from './setup'

let fixture: Fixture
beforeEach(async () => {
  fixture = await setup()
})

describe('access', () => {
  it('hides a private dream and its history from others', async () => {
    const { app, secret } = fixture
    for (const viewer of [null, OTHER]) {
      await rejects(app.dreams.get(viewer, secret.id), 'not-found')
      await rejects(app.dreams.history(viewer, secret.id), 'not-found')
    }
    expect(await app.dreams.get(OWNER, secret.id)).toMatchObject(secret)
    expect(await app.dreams.history(OWNER, secret.id)).toEqual([])
    await rejects(app.dreams.get(OWNER, 'missing'), 'not-found')
  })

  it('lets anyone read a public dream but only its owner the history', async () => {
    const { app, open } = fixture
    for (const viewer of [null, OTHER, OWNER]) {
      expect(await app.dreams.get(viewer, open.id)).toMatchObject({ ...open, is_mine: viewer === OWNER, author: { handle: 'owner' } })
    }
    await app.dreams.update(OWNER, open.id, { description: '公開的字' })
    for (const viewer of [null, OTHER]) await rejects(app.dreams.history(viewer, open.id), 'not-found')
    expect(await app.dreams.history(OWNER, open.id)).toHaveLength(1)
  })

  it('lets only the owner change or delete', async () => {
    const { app, store, secret, open } = fixture
    for (const change of [
      (viewer: string | null, id: string) => app.dreams.update(viewer, id, { title: 'x' }),
      (viewer: string | null, id: string) => app.dreams.delete(viewer, id),
    ]) {
      await rejects(change(null, open.id), 'unauthenticated')
      await rejects(change(OTHER, open.id), 'forbidden')
      await rejects(change(OTHER, secret.id), 'not-found')
    }
    expect(await store.dreams.find()).toMatchObject([{ id: secret.id, title: '' }, { id: open.id, title: '' }])
  })

  it('lists only the dreams of the caller', async () => {
    const { app, secret, open } = fixture
    await rejects(app.dreams.listAll(null), 'unauthenticated')
    await rejects(app.dreams.listMonth(null, 2026, 8), 'unauthenticated')
    expect(await app.dreams.listAll(OWNER)).toEqual([open, secret])
    expect(await app.dreams.listMonth(OWNER, 2026, 8)).toEqual([secret, open])
    expect(await app.dreams.listAll(OTHER)).toEqual([])
    expect(await app.dreams.listMonth(OTHER, 2026, 8)).toEqual([])
  })
})

it('refuses a date in the future, with a day for time zones', async () => {
  const { dream } = fixture
  await expect(dream('private', '2026-08-11')).resolves.toMatchObject({ date: '2026-08-11' })
  await rejects(dream('private', '2026-08-12'), 'invalid')
})

it('counts months from 1 and keeps their first and last day', async () => {
  const { app, clock, dream } = fixture
  clock.now = '2026-09-01T04:00:00.000Z'
  await dream('private', '2026-07-31')
  await dream('private', '2026-08-31')
  await dream('private', '2026-09-01')
  const dates = (await app.dreams.listMonth(OWNER, 2026, 8)).map(({ date }) => date)
  expect(dates).toEqual(['2026-08-01', '2026-08-02', '2026-08-31'])
  for (const month of [0, 13, 1.5, NaN]) await rejects(app.dreams.listMonth(OWNER, 2026, month), 'invalid')
})

describe('create', () => {
  const input = { date: '2026-08-05', description: '月海' }

  it('requires login', () => rejects(fixture.app.dreams.create(null, input), 'unauthenticated'))

  it('ignores an owner sent by the caller and takes the first candidate as title', async () => {
    const { app, store } = fixture
    const dream = await app.dreams.create(OTHER, { ...input, title_candidates: ['甲', '乙'], user_id: OWNER } as typeof input)
    expect(dream).toMatchObject({ title: '甲', tags: [], kind: 'night', visibility: 'public' })
    expect(await store.dreams.get(dream.id)).toMatchObject({ user_id: OTHER })
  })

  it('takes the default visibility of the user unless one is given', async () => {
    const { app } = fixture
    await app.users.update(OWNER, { default_visibility: 'private' })
    expect(await app.dreams.create(OWNER, { ...input, kind: 'nap' })).toMatchObject({ kind: 'nap', visibility: 'private' })
    expect(await app.dreams.create(OWNER, { ...input, visibility: 'public' })).toMatchObject({ visibility: 'public' })
  })

  it('keeps several dreams of one day in the order they were written', async () => {
    const { app, clock, secret, open } = fixture
    const written = []
    for (const [hour, description] of [['01', '夜夢'], ['06', '午睡'], ['09', '小睡']]) {
      clock.now = `2026-08-05T${hour}:00:00.000Z`
      written.push(await app.dreams.create(OWNER, { ...input, description }))
    }
    expect(await app.dreams.listMonth(OWNER, 2026, 8)).toEqual([secret, open, ...written])
    expect(await app.dreams.listAll(OWNER)).toEqual([...written.reverse(), open, secret])
  })

  it.each([
    { date: '2026-02-30' },
    { description: ' ' },
    { description: 'x'.repeat(50_001) },
    { title: 5 },
    { tags: 'x' },
    { tags: [1] },
    { title_candidates: ['x'.repeat(50_000)] },
    { visibility: 'friends' },
    { kind: 'siesta' },
  ])('rejects invalid input %#', async (fields) => {
    await rejects(fixture.app.dreams.create(OWNER, { ...input, ...fields } as typeof input), 'invalid')
  })
})

describe('update', () => {
  it('saves the change and its log together', async () => {
    const { app, open, clock } = fixture
    clock.now = '2026-08-11T00:00:00.000Z'
    const updated = await app.dreams.update(OWNER, open.id, { title: '新', tags: ['a'], user_id: OTHER } as object)
    expect(updated).toEqual({ ...open, title: '新', tags: ['a'], updated_at: clock.now })
    expect(await app.dreams.history(OWNER, open.id)).toMatchObject([
      { changes: { title: { from: '', to: '新' }, tags: { from: '[]', to: '["a"]' } }, created_at: clock.now },
    ])
  })

  it('writes nothing when nothing changed', async () => {
    const { app, open } = fixture
    expect(await app.dreams.update(OWNER, open.id, { title: open.title })).toEqual(open)
    expect(await app.dreams.history(OWNER, open.id)).toEqual([])
  })

  it('rejects an empty description', () =>
    rejects(fixture.app.dreams.update(OWNER, fixture.open.id, { description: '' }), 'invalid'))
})

it('deletes a dream with everything under it and nothing else', async () => {
  const { app, store, open, secret, begin, addArtwork } = fixture
  const artwork = await addArtwork({ mode: 'custom' })
  const kept = await begin({ dreamId: secret.id })
  await app.comments.create(OTHER, { target_type: 'dream', target_id: open.id, content: 'x' })
  await app.comments.create(OTHER, { target_type: 'comic', target_id: artwork.id, content: 'x' })
  await app.dreams.update(OWNER, open.id, { title: 'x' })
  await app.dreams.update(OWNER, secret.id, { title: 'x' })

  await app.dreams.delete(OWNER, open.id)
  expect(await store.dreams.get(open.id)).toBeNull()
  expect(await store.comments.find()).toEqual([])
  expect(await store.artworks.find()).toMatchObject([{ id: kept.id }])
  expect(await store.editLogs.find()).toMatchObject([{ dream_id: secret.id }])
})

describe('feed', () => {
  it('pages through equal timestamps without gaps or repeats', async () => {
    const { app, clock, dream } = fixture
    for (let day = 1; day <= 23; day++) await dream('public', `2026-07-${String(day).padStart(2, '0')}`)
    clock.now = '2026-08-12T00:00:00.000Z'
    const newest = await dream('public', '2026-08-11')

    const seen: string[] = []
    let cursor: string | null = null
    do {
      const page = await app.dreams.feed(null, cursor)
      expect(page.items.length).toBeLessThanOrEqual(10)
      seen.push(...page.items.map(({ id }) => id))
      cursor = page.nextCursor
    } while (cursor)
    expect(seen).toHaveLength(25)
    expect(new Set(seen).size).toBe(25)
    expect(seen[0]).toBe(newest.id)
  })

  it('shows public dreams only, with author and artworks', async () => {
    const { app, open, addArtwork } = fixture
    const artwork = await addArtwork({ url: 'drive://a', operation: 'operations/1' })
    const { items, nextCursor } = await app.dreams.feed(OTHER)
    expect(nextCursor).toBeNull()
    const author = { handle: 'owner', name: 'owner', avatar_url: '', bio: '' }
    const { user_id: _, ...shown } = artwork
    expect(items).toEqual([
      { ...open, is_mine: false, author, artworks: [{ ...shown, operation: '', is_mine: false }], comment_count: 0 },
    ])
  })

  it('counts the comments of a page with one query, without cleared ones', async () => {
    const { app, store, open, dream } = fixture
    const quiet = await dream('public', '2026-08-03')
    const input = { target_type: 'dream', target_id: open.id, content: 'x' } as const
    const root = await app.comments.create(OTHER, input)
    await app.comments.create(OWNER, { ...input, parent_id: root.id })
    await app.comments.create(OWNER, input)
    const countBy = vi.spyOn(store.comments, 'countBy')
    const counts = async (viewer: string | null) => {
      const pages = [await app.dreams.feed(viewer), await app.dreams.listPublic(viewer, 'owner')]
      return pages.map(({ items }) => Object.fromEntries(items.map(({ id, comment_count }) => [id, comment_count])))
    }
    for (const viewer of [null, OTHER]) {
      expect(await counts(viewer)).toEqual(Array(2).fill({ [open.id]: 3, [quiet.id]: 0 }))
    }
    expect(countBy).toHaveBeenCalledTimes(4)
    await app.users.deleteAccount(OTHER, 'other')
    expect((await counts(null))[0][open.id]).toBe(2)
  })

  it('pages through the public dreams of one author', async () => {
    const { app, open, dream } = fixture
    for (let day = 1; day <= 10; day++) await dream('public', `2026-07-${String(day).padStart(2, '0')}`)
    await dream('public', '2026-07-01', OTHER)

    const first = await app.dreams.listPublic(null, 'owner')
    expect(first.items).toHaveLength(10)
    const second = await app.dreams.listPublic(OWNER, 'owner', first.nextCursor)
    expect(second.nextCursor).toBeNull()
    const seen = [...first.items, ...second.items]
    expect(new Set(seen.map(({ id }) => id)).size).toBe(11)
    expect(seen.every(({ author, visibility }) => author?.handle === 'owner' && visibility === 'public')).toBe(true)
    expect(seen.map(({ id }) => id)).toContain(open.id)
    expect(await app.dreams.listPublic(null, 'missing')).toEqual({ items: [], nextCursor: null })
  })

  it('keeps a dream whose author is gone', async () => {
    const { app, store, open } = fixture
    await store.commit([{ type: 'remove', collection: 'users', key: OWNER }])
    expect((await app.dreams.feed(null)).items).toMatchObject([{ id: open.id, author: null }])
  })

  it('is empty without public dreams and rejects a broken cursor', async () => {
    const { app, store, open } = fixture
    await store.commit([save('dreams', { ...(await store.dreams.get(open.id))!, visibility: 'private' })])
    expect(await app.dreams.feed(OWNER)).toEqual({ items: [], nextCursor: null })
    await rejects(app.dreams.feed(null, 'broken'), 'invalid')
  })
})
