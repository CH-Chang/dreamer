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

it('waits a day for a video that Google is making, but not for an unclaimed one', async () => {
  const { app, open, clock, begin } = fixture
  const { id } = await begin({ kind: 'video' })
  await app.artworks.claim(OWNER, id)
  await app.artworks.setSystemOperation(OWNER, id, 'operations/1')
  const claimed = await begin({ kind: 'video' })
  await app.artworks.claim(OWNER, claimed.id)
  await begin({ kind: 'video' })
  const statuses = async () => {
    const works = await app.artworks.list(OWNER, open.id)
    return ['operations/1', 'claimed', ''].map((operation) => works.find((work) => work.operation === operation)!.status)
  }
  const start = Date.parse(clock.now)
  clock.now = new Date(start + 30 * 60_000).toISOString()
  expect(await statuses()).toEqual(['generating', 'failed', 'failed'])
  clock.now = new Date(start + 24 * 3_600_000 - 1).toISOString()
  expect(await app.artworks.getOperation(OWNER, id)).toMatchObject({ operation: 'operations/1' })
  clock.now = new Date(start + 24 * 3_600_000).toISOString()
  expect(await statuses()).toEqual(['failed', 'failed', 'failed'])
  await rejects(app.artworks.getOperation(OWNER, id), 'conflict')
})

describe('a lost work', () => {
  const before = '2026-08-10T03:50:00.000Z'
  const lost = (fields = {}) => fixture.addArtwork({ url: 'drive://a', updated_at: before, ...fields })

  it('makes its dream private with the reason in the history, once', async () => {
    const { app, store, open } = fixture
    const { id } = await lost()
    await Promise.all([app.artworks.markLost('drive://a'), app.artworks.markLost('drive://a')])
    expect(await store.artworks.get(id)).toMatchObject({ status: 'lost', url: 'drive://a' })
    expect(await store.dreams.get(open.id)).toMatchObject({ visibility: 'private', description: 'public dream' })
    expect(await app.dreams.history(OWNER, open.id)).toMatchObject([
      { changes: { lost: { from: 'comic', to: '' }, visibility: { from: 'public', to: 'private' } } },
    ])

    await app.dreams.update(OWNER, open.id, { visibility: 'public' })
    await app.artworks.markLost('drive://a')
    expect((await store.dreams.get(open.id))!.visibility).toBe('public')
    expect(await store.editLogs.count()).toBe(2)
  })

  it('leaves the dream public while another work remains', async () => {
    const { app, store, open } = fixture
    await lost()
    await lost({ kind: 'video', url: 'drive://b' })
    await lost({ url: '', status: 'failed' })
    await app.artworks.markLost('drive://a')
    expect((await store.dreams.get(open.id))!.visibility).toBe('public')
    await app.artworks.markLost('drive://b')
    expect((await store.dreams.get(open.id))!.visibility).toBe('private')
  })

  it('makes the dream private when its last two works go at once', async () => {
    const { app, store, open } = fixture
    await lost()
    await lost({ kind: 'video', url: 'drive://b' })
    await Promise.all([app.artworks.markLost('drive://a'), app.artworks.markLost('drive://b')])
    expect((await store.artworks.find()).map(({ status }) => status)).toEqual(['lost', 'lost'])
    expect((await store.dreams.get(open.id))!.visibility).toBe('private')
  })

  it('is shown to its owner only', async () => {
    const { app, open } = fixture
    const { id } = await lost()
    await app.artworks.markLost('drive://a')
    await app.dreams.update(OWNER, open.id, { visibility: 'public' })
    expect(await app.artworks.list(OWNER, open.id)).toMatchObject([{ id, status: 'lost' }])
    for (const viewer of [null, OTHER]) expect(await app.artworks.list(viewer, open.id)).toEqual([])
    expect((await app.dreams.feed(OWNER)).items).toMatchObject([{ artworks: [] }])
    expect(await app.artworks.canView(OWNER, 'drive://a')).toBe(false)
    const comment = { target_type: 'comic', target_id: id, content: '好看' } as const
    await rejects(app.comments.create(OTHER, comment), 'not-found')
  })

  it('needs ten minutes to have passed since it was finished', async () => {
    const { app, store, clock } = fixture
    await lost({ updated_at: '2026-08-10T03:50:00.001Z' })
    await app.artworks.markLost('drive://a')
    expect(await store.artworks.find()).toMatchObject([{ status: 'done' }])
    clock.now = '2026-08-10T04:00:00.001Z'
    await app.artworks.markLost('drive://a')
    expect(await store.artworks.find()).toMatchObject([{ status: 'lost' }])
  })

  it('ignores unfinished works and files it does not know', async () => {
    const { app, store } = fixture
    await lost({ status: 'failed' })
    await app.artworks.markLost('drive://a')
    await app.artworks.markLost('drive://unknown')
    expect(await store.artworks.find()).toMatchObject([{ status: 'failed' }])
    expect(await store.editLogs.count()).toBe(0)
  })

  it('returns when Drive has the file again, without publishing the dream', async () => {
    const { app, store, files, open } = fixture
    const { id } = await lost()
    await rejects(app.artworks.restore(OWNER, id), 'conflict')
    await app.artworks.markLost('drive://a')
    await rejects(app.artworks.restore(OWNER, id), 'conflict')
    files.add('drive://a')
    await rejects(app.artworks.restore(null, id), 'unauthenticated')
    await rejects(app.artworks.restore(OTHER, id), 'not-found')
    expect(await app.artworks.restore(OWNER, id)).toMatchObject({ status: 'done', url: 'drive://a' })
    expect((await store.dreams.get(open.id))!.visibility).toBe('private')
  })

  it('can be removed by its owner, unlike a finished one', async () => {
    const { app, store } = fixture
    const { id } = await lost()
    await app.comments.create(OTHER, { target_type: 'comic', target_id: id, content: '好看' })
    await rejects(app.artworks.delete(OWNER, id), 'conflict')
    await app.artworks.markLost('drive://a')
    await rejects(app.artworks.delete(OTHER, id), 'not-found')
    await app.artworks.delete(OWNER, id)
    expect([await store.artworks.count(), await store.comments.count()]).toEqual([0, 0])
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

it('keeps at most 30 works in one dream', async () => {
  const { app, begin, addArtwork } = fixture
  for (let count = 0; count < 29; count++) await addArtwork({})
  await addArtwork({ status: 'failed' })
  const { id } = await begin()
  await rejects(begin(), 'invalid')
  await app.artworks.fail(OWNER, id)
  await expect(begin()).resolves.toBeDefined()
})

it('ends once, also when two answers arrive together', async () => {
  const { app, store, begin } = fixture
  const { id } = await begin()
  const results = await Promise.allSettled([app.artworks.finish(OWNER, id, 'drive://a'), app.artworks.fail(OWNER, id)])
  expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected'])
  const ended = await store.artworks.get(id)
  expect(ended?.url === 'drive://a').toBe(ended?.status === 'done')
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

  it('counts what was handed to the AI, for each person and kind', async () => {
    const { app, begin, draw } = fixture
    await app.users.update(OWNER, { custom_gcp_project_id: 'my-project' })
    await draw()
    await draw({ kind: 'video' })
    await begin()
    await begin({ mode: 'custom' })
    expect(await app.artworks.usage(OWNER, 'comic')).toMatchObject({ daily: 1, monthly: 1 })
    expect(await app.artworks.usage(OWNER, 'video')).toMatchObject({ daily: 1, monthly: 1 })
    expect(await app.artworks.usage(OTHER, 'comic')).toMatchObject({ daily: 0, monthly: 0 })
  })

  it('resets the day and the month at midnight in Taipei', async () => {
    const { app, clock, draw } = fixture
    const usage = async () => {
      const { daily, monthly } = await app.artworks.usage(OWNER, 'comic')
      return [daily, monthly]
    }
    clock.now = '2026-08-30T15:59:59.999Z'
    await draw()
    clock.now = '2026-08-30T16:00:00.000Z'
    await draw()
    expect(await usage()).toEqual([1, 2])
    clock.now = '2026-08-31T16:00:00.000Z'
    expect(await usage()).toEqual([0, 0])
  })

  it.each([
    [1, 9, '今日'],
    [9, 1, '本月'],
  ])('stops at %i a day or %i a month', async (daily_limit, monthly_limit, period) => {
    const { app, begin, draw } = fixture
    await app.rateLimits.save(ADMIN, { type: 'comic', scope: 'owner', daily_limit, monthly_limit })
    const early = await begin()
    await draw()
    const refusal = { code: 'quota', message: expect.stringContaining(period) }
    await expect(begin()).rejects.toMatchObject(refusal)
    await expect(app.artworks.claim(OWNER, early.id)).rejects.toMatchObject(refusal)
  })

  it('charges a claimed run that fails, but not one that is released', async () => {
    const { app, begin } = fixture
    const daily = async () => (await app.artworks.usage(OWNER, 'comic')).daily
    const failed = await begin()
    await app.artworks.claim(OWNER, failed.id)
    await app.artworks.fail(OWNER, failed.id)
    expect(await daily()).toBe(1)

    const refused = await begin()
    const { release } = await app.artworks.claim(OWNER, refused.id)
    expect(await daily()).toBe(2)
    await release()
    expect(await fixture.store.artworks.get(refused.id)).toMatchObject({ status: 'failed', operation: '' })
    expect(await daily()).toBe(1)
  })

  it('stays used after the dream is deleted', async () => {
    const { app, store, open, draw } = fixture
    const id = await draw()
    await app.artworks.finish(OWNER, id, 'drive://a')
    const usage = await app.artworks.usage(OWNER, 'comic')

    await app.dreams.delete(OWNER, open.id)
    expect(await app.artworks.usage(OWNER, 'comic')).toEqual(usage)
    expect(await store.artworks.find()).toEqual([])
    expect(await app.artworks.canView(OWNER, 'drive://a')).toBe(false)
    expect(await app.artworks.listMine(OWNER)).toEqual([])
    await rejects(app.artworks.fail(OWNER, id), 'not-found')
  })

  it('of the whole site stops everyone and can turn the AI off', async () => {
    const { app, begin, draw } = fixture
    expect(await app.rateLimits.listSite(ADMIN)).toEqual([
      { type: 'comic', daily: 0, monthly: 0, daily_limit: 30, monthly_limit: 300 },
      { type: 'video', daily: 0, monthly: 0, daily_limit: 10, monthly_limit: 100 },
      { type: 'text', daily: 0, monthly: 0, daily_limit: 500, monthly_limit: 5000 },
    ])
    await app.rateLimits.saveSite(ADMIN, 'comic', { daily_limit: 1, monthly_limit: 10 })
    await draw()
    await expect(begin()).rejects.toMatchObject({ code: 'quota', message: '今天全站的 AI 額度用完了，明天再來' })
    await app.rateLimits.saveSite(ADMIN, 'comic', { daily_limit: 10, monthly_limit: 1 })
    await expect(begin()).rejects.toMatchObject({ code: 'quota', message: '本月全站的 AI 額度用完了，下個月再來' })
    await app.rateLimits.saveSite(ADMIN, 'text', { daily_limit: 0, monthly_limit: 5000 })
    await expect(app.rateLimits.takeText(OTHER)).rejects.toMatchObject({ message: '全站的 AI 目前暫停使用' })
    expect(await app.rateLimits.list(ADMIN)).toEqual([])
    await draw({ kind: 'video' })
  })

  it('requires login and a known kind for usage', async () => {
    await rejects(fixture.app.artworks.usage(null, 'comic'), 'unauthenticated')
    await rejects(fixture.app.artworks.usage(OWNER, 'song' as 'comic'), 'invalid')
  })
})

describe('media', () => {
  it('refuses a file that belongs to a work or the picture of someone else', async () => {
    const { app, dream, avatars, addArtwork } = fixture
    await addArtwork({ url: 'drive://drawn' })
    avatars.add(`${OWNER} drive://face`)
    await app.users.update(OWNER, { avatar_url: 'drive://face' })
    await app.users.update(OTHER, { custom_gcp_project_id: 'my-project' })
    const bait = await dream('private', '2026-08-03', OTHER)
    const { id } = await app.artworks.begin(OTHER, { dreamId: bait.id, kind: 'comic', mode: 'custom', withCharacter: false })
    for (const name of ['drawn', 'face']) await rejects(app.artworks.finish(OTHER, id, `drive://${name}`), 'forbidden')
    expect(await app.artworks.canView(null, 'drive://drawn')).toBe(true)
    expect(await app.artworks.finish(OTHER, id, 'drive://own')).toMatchObject({ status: 'done' })
  })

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
    const { app, dream, secret, avatars, addArtwork } = fixture
    await addArtwork({ url: 'drive://secret', dream_id: secret.id })
    avatars.add(`${OTHER} drive://secret`)
    const bait = await dream('public', '2026-08-03', OTHER)
    await addArtwork({ url: 'drive://secret', dream_id: bait.id, user_id: OTHER })
    await app.users.update(OTHER, { avatar_url: 'drive://secret' })
    expect(await app.artworks.canView(OTHER, 'drive://secret')).toBe(false)
  })

  it('shows avatars to everyone and refuses unknown or malformed files', async () => {
    const { app, avatars, addArtwork } = fixture
    avatars.add(`${OWNER} drive://face`)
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
