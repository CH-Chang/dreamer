import { beforeEach, describe, expect, it } from 'vitest'
import { save, type Viewer } from '../src'
import { toArtworkView } from '../src/usecases/artworks'
import { ADMIN, OTHER, OWNER, rejects, setup, type Fixture } from './setup'

let fixture: Fixture
beforeEach(async () => {
  fixture = await setup()
})

const view = (artwork: Parameters<typeof toArtworkView>[0], viewer: Viewer) =>
  toArtworkView(artwork, viewer, new Date(fixture.clock.now))

const after = (minutes: number) => new Date(Date.parse(fixture.clock.now) + minutes * 60_000).toISOString()

describe('access', () => {
  it('shows artworks only to viewers of the dream and the operation only to the owner', async () => {
    const { app, secret, open, addArtwork } = fixture
    await addArtwork({ dream_id: secret.id })
    const artwork = await addArtwork({ operation: 'operations/1' })
    for (const viewer of [null, OTHER]) {
      await rejects(app.artworks.list(viewer, secret.id), 'not-found')
      expect(await app.artworks.list(viewer, open.id)).toEqual([{ ...view(artwork, viewer), operation: '', is_mine: false }])
    }
    expect(await app.artworks.list(OWNER, secret.id)).toHaveLength(1)
    expect(await app.artworks.list(OWNER, open.id)).toEqual([view(artwork, OWNER)])
  })

  it('lists the own artworks of the caller', async () => {
    const { app, addArtwork } = fixture
    const artwork = await addArtwork({})
    await rejects(app.artworks.listMine(null), 'unauthenticated')
    expect(await app.artworks.listMine(OTHER)).toEqual([])
    expect(await app.artworks.listMine(OWNER)).toEqual([view(artwork, OWNER)])
  })

  it('lets only the dream owner begin', async () => {
    const { app, open, secret } = fixture
    const input = { dreamId: open.id, kind: 'comic', mode: 'system', withCharacter: false } as const
    await rejects(app.artworks.begin(null, input), 'unauthenticated')
    await rejects(app.artworks.begin(OTHER, input), 'forbidden')
    await rejects(app.artworks.begin(OTHER, { ...input, dreamId: secret.id }), 'not-found')
    expect(await app.artworks.begin(OWNER, input)).toMatchObject({ is_mine: true, status: 'generating', url: '' })
  })

  it('lets only the owner drive a run', async () => {
    const { app, store, secret, begin } = fixture
    const shown = await begin()
    const hidden = await begin({ dreamId: secret.id })
    const actions = [
      (viewer: Viewer, id: string) => app.artworks.finish(viewer, id, 'drive://a'),
      (viewer: Viewer, id: string) => app.artworks.fail(viewer, id),
      (viewer: Viewer, id: string) => app.artworks.claim(viewer, id),
      (viewer: Viewer, id: string) => app.artworks.release(viewer, id),
      (viewer: Viewer, id: string) => app.artworks.setOperation(viewer, id, 'operations/1'),
      (viewer: Viewer, id: string) => app.artworks.setSystemOperation(viewer, id, 'operations/1'),
      (viewer: Viewer, id: string) => app.artworks.getOperation(viewer, id),
    ]
    for (const action of actions) {
      await rejects(action(null, shown.id), 'unauthenticated')
      await rejects(action(OTHER, shown.id), 'forbidden')
      await rejects(action(OTHER, hidden.id), 'not-found')
      await rejects(action(OWNER, 'missing'), 'not-found')
    }
    expect((await store.artworks.find()).map((artwork) => view(artwork, OWNER))).toEqual([shown, hidden])
  })
})

describe('run', () => {
  it('is claimed once and returns the prompt in the user language', async () => {
    const { app, begin } = fixture
    await app.users.update(OWNER, { language: 'en-US' })
    const { id } = await begin()
    expect(await app.artworks.claim(OWNER, id)).toMatchObject({
      artwork: { id, kind: 'comic', operation: 'claimed' },
      prompt: 'Dream comic illustration style: public dream',
    })
    await rejects(app.artworks.claim(OWNER, id), 'conflict')
  })

  it('stores the operation once, after the claim', async () => {
    const { app, begin } = fixture
    const { id } = await begin({ kind: 'video' })
    await rejects(app.artworks.setSystemOperation(OWNER, id, 'operations/1'), 'conflict')
    await rejects(app.artworks.getOperation(OWNER, id), 'conflict')
    await app.artworks.claim(OWNER, id)
    await rejects(app.artworks.getOperation(OWNER, id), 'conflict')
    await rejects(app.artworks.setSystemOperation(OWNER, id, ''), 'invalid')
    await app.artworks.setSystemOperation(OWNER, id, 'operations/1')
    await rejects(app.artworks.setSystemOperation(OWNER, id, 'operations/2'), 'conflict')
    await rejects(app.artworks.claim(OWNER, id), 'conflict')
    expect(await app.artworks.getOperation(OWNER, id)).toEqual({
      model: 'veo-3.1-fast-generate-001',
      operation: 'operations/1',
    })
  })

  it('does not let its owner choose the operation of a system run', async () => {
    const { app, begin } = fixture
    const { id } = await begin()
    await app.artworks.claim(OWNER, id)
    await rejects(app.artworks.setOperation(OWNER, id, 'operations/1'), 'invalid')
  })

  it('ends once', async () => {
    const { app, begin } = fixture
    const done = await begin()
    await rejects(app.artworks.finish(OWNER, done.id, 'https://evil.example/a.png'), 'invalid')
    expect(await app.artworks.finish(OWNER, done.id, 'drive://a')).toMatchObject({ status: 'done', url: 'drive://a' })
    await rejects(app.artworks.fail(OWNER, done.id), 'conflict')
    await rejects(app.artworks.claim(OWNER, done.id), 'conflict')

    const failed = await begin()
    expect(await app.artworks.fail(OWNER, failed.id)).toMatchObject({ status: 'failed' })
    await rejects(app.artworks.finish(OWNER, failed.id, 'drive://b'), 'conflict')
  })

  it('reads as failed 30 minutes after creation, but a late result is kept', async () => {
    const { app, open, clock, begin } = fixture
    const { id } = await begin()
    const status = async () => (await app.artworks.list(OWNER, open.id))[0].status
    const start = clock.now
    clock.now = new Date(Date.parse(start) + 30 * 60_000 - 1).toISOString()
    expect(await status()).toBe('generating')
    clock.now = new Date(Date.parse(start) + 30 * 60_000).toISOString()
    expect(await status()).toBe('failed')
    expect((await app.dreams.feed(null)).items[0].artworks[0].status).toBe('failed')
    await rejects(app.artworks.claim(OWNER, id), 'conflict')
    await app.artworks.finish(OWNER, id, 'drive://a')
    expect(await status()).toBe('done')
  })

  it('rejects an unknown kind or mode', async () => {
    await rejects(fixture.begin({ kind: 'song' as 'comic' }), 'invalid')
    await rejects(fixture.begin({ mode: 'free' as 'custom' }), 'invalid')
  })
})

describe('custom mode', () => {
  it('needs a project, is not counted and never gets a system run', async () => {
    const { app, begin } = fixture
    await rejects(begin({ mode: 'custom' }), 'invalid')
    await app.users.update(OWNER, { custom_gcp_project_id: 'my-project' })
    const { id } = await begin({ mode: 'custom' })
    expect(await app.artworks.usage(OWNER, 'comic')).toMatchObject({ daily: 0, monthly: 0 })
    await rejects(app.artworks.claim(OWNER, id), 'invalid')
    expect(await app.artworks.finish(OWNER, id, 'drive://a')).toMatchObject({ status: 'done' })
  })

  it('stores its operation once for the owner to resume', async () => {
    const { app, open, begin } = fixture
    await app.users.update(OWNER, { custom_gcp_project_id: 'my-project' })
    const { id } = await begin({ mode: 'custom', kind: 'video' })
    await rejects(app.artworks.setSystemOperation(OWNER, id, 'operations/1'), 'invalid')
    await app.artworks.setOperation(OWNER, id, 'operations/1')
    await rejects(app.artworks.setOperation(OWNER, id, 'operations/2'), 'conflict')
    expect(await app.artworks.list(OWNER, open.id)).toMatchObject([{ operation: 'operations/1' }])
    expect(await app.artworks.list(OTHER, open.id)).toMatchObject([{ operation: '' }])
  })

  it('works when the system quota is used up', async () => {
    const { app, begin } = fixture
    await app.users.update(OWNER, { custom_gcp_project_id: 'my-project' })
    await app.rateLimits.save(ADMIN, { type: 'comic', scope: 'system', daily_limit: 0, monthly_limit: 0 })
    await rejects(begin(), 'quota')
    await expect(begin({ mode: 'custom' })).resolves.toBeDefined()
  })
})

describe('quota', () => {
  it('takes the user limit, then the system limit, then the default', async () => {
    const { app } = fixture
    const limits = async () => {
      const { daily_limit, monthly_limit } = await app.artworks.usage(OWNER, 'video')
      return [daily_limit, monthly_limit]
    }
    expect(await limits()).toEqual([5, 30])
    expect(await app.artworks.usage(OWNER, 'comic')).toMatchObject({ daily_limit: 10, monthly_limit: 60 })
    await app.rateLimits.save(ADMIN, { type: 'video', scope: 'system', daily_limit: 3, monthly_limit: 4 })
    await app.rateLimits.save(ADMIN, { type: 'video', scope: 'other', daily_limit: 7, monthly_limit: 7 })
    expect(await limits()).toEqual([3, 4])
    await app.rateLimits.save(ADMIN, { type: 'video', scope: 'owner', daily_limit: 0, monthly_limit: 2 })
    expect(await limits()).toEqual([0, 2])
  })

  it('counts own system artworks of that kind unless they failed before the claim', async () => {
    const { app, addArtwork } = fixture
    await addArtwork({})
    await addArtwork({ status: 'generating' })
    await addArtwork({ status: 'generating', created_at: after(-30) })
    await addArtwork({ status: 'failed' })
    await addArtwork({ status: 'failed', operation: 'operations/1' })
    await addArtwork({ mode: 'custom' })
    await addArtwork({ kind: 'video' })
    await addArtwork({ user_id: OTHER })
    expect(await app.artworks.usage(OWNER, 'comic')).toMatchObject({ daily: 4, monthly: 4 })
  })

  it('resets the day and the month at midnight in Taipei', async () => {
    const { app, clock, addArtwork } = fixture
    const usage = async (now: string) => {
      clock.now = now
      const { daily, monthly } = await app.artworks.usage(OWNER, 'comic')
      return [daily, monthly]
    }
    await addArtwork({ created_at: '2026-08-30T15:59:59.999Z' })
    await addArtwork({ created_at: '2026-08-30T16:00:00.000Z' })
    expect(await usage('2026-08-31T15:59:59.999Z')).toEqual([1, 2])
    expect(await usage('2026-08-31T16:00:00.000Z')).toEqual([0, 0])
  })

  it.each([
    [1, 9, '今日'],
    [9, 1, '本月'],
  ])('stops at %i a day or %i a month', async (daily_limit, monthly_limit, period) => {
    const { app, begin } = fixture
    await app.rateLimits.save(ADMIN, { type: 'comic', scope: 'owner', daily_limit, monthly_limit })
    const { id } = await begin()
    await expect(begin()).rejects.toMatchObject({ code: 'quota', message: expect.stringContaining(period) })
    await app.artworks.fail(OWNER, id)
    await expect(begin()).resolves.toBeDefined()
  })

  it('charges a claimed run that fails, but not one that is released', async () => {
    const { app, begin } = fixture
    const daily = async () => (await app.artworks.usage(OWNER, 'comic')).daily
    const failed = await begin()
    await app.artworks.claim(OWNER, failed.id)
    await app.artworks.fail(OWNER, failed.id)
    expect(await daily()).toBe(1)
    await rejects(app.artworks.release(OWNER, failed.id), 'conflict')

    const refused = await begin()
    await app.artworks.claim(OWNER, refused.id)
    expect(await app.artworks.release(OWNER, refused.id)).toMatchObject({ status: 'failed', operation: '' })
    expect(await daily()).toBe(1)
  })

  it('stays used after the dream is deleted, without keeping the picture', async () => {
    const { app, store, open, begin, addArtwork } = fixture
    const { id } = await begin()
    await app.artworks.claim(OWNER, id)
    await app.artworks.finish(OWNER, id, 'drive://a')
    await addArtwork({ mode: 'custom' })
    await addArtwork({ status: 'failed' })
    await addArtwork({ created_at: '2026-07-31T15:59:59.999Z' })
    const usage = await app.artworks.usage(OWNER, 'comic')

    await app.dreams.delete(OWNER, open.id)
    expect(await app.artworks.usage(OWNER, 'comic')).toEqual(usage)
    expect(await store.artworks.find()).toMatchObject([{ id, dream_id: '', url: '' }])
    expect(await app.artworks.canView(OWNER, 'drive://a')).toBe(false)
    expect(await app.artworks.listMine(OWNER)).toEqual([])
    await rejects(app.artworks.fail(OWNER, id), 'not-found')
  })

  it('requires login and a known kind for usage', async () => {
    await rejects(fixture.app.artworks.usage(null, 'comic'), 'unauthenticated')
    await rejects(fixture.app.artworks.usage(OWNER, 'song' as 'comic'), 'invalid')
  })
})

describe('media', () => {
  it('follows the visibility of the dream', async () => {
    const { app, secret, addArtwork } = fixture
    await addArtwork({ url: 'drive://open' })
    await addArtwork({ url: 'drive://secret', dream_id: secret.id })
    for (const viewer of [null, OTHER]) {
      expect(await app.artworks.canView(viewer, 'drive://open')).toBe(true)
      expect(await app.artworks.canView(viewer, 'drive://secret')).toBe(false)
    }
    expect(await app.artworks.canView(OWNER, 'drive://secret')).toBe(true)
  })

  it('does not expose a private file through a public dream or an avatar', async () => {
    const { app, dream, secret, addArtwork } = fixture
    await addArtwork({ url: 'drive://secret', dream_id: secret.id })
    const bait = await dream('public', '2026-08-03', OTHER)
    await addArtwork({ url: 'drive://secret', dream_id: bait.id, user_id: OTHER })
    await app.users.update(OTHER, { avatar_url: 'drive://secret' })
    expect(await app.artworks.canView(OTHER, 'drive://secret')).toBe(false)
  })

  it('shows avatars to everyone and refuses unknown or malformed files', async () => {
    const { app, addArtwork } = fixture
    await app.users.update(OWNER, { avatar_url: 'drive://face' })
    await addArtwork({ url: 'drive://orphan', dream_id: 'missing' })
    expect(await app.artworks.canView(null, 'drive://face')).toBe(true)
    for (const url of ['drive://unknown', 'drive://orphan', '', 'https://a.b']) {
      expect(await app.artworks.canView(OWNER, url)).toBe(false)
    }
  })
})

it('claims only while the dream still belongs to the caller', async () => {
  const { app, store, open, begin } = fixture
  const { id } = await begin()
  await store.commit([save('dreams', { ...(await store.dreams.get(open.id))!, user_id: OTHER })])
  await rejects(app.artworks.claim(OWNER, id), 'forbidden')
})
