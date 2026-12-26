import { beforeEach, describe, expect, it } from 'vitest'
import { save } from '../src'
import { ADMIN, google, OTHER, OWNER, rejects, setup, type Fixture } from './setup'

let fixture: Fixture
let social: Fixture['app']['social']
beforeEach(async () => {
  fixture = await setup()
  social = fixture.app.social
})

const handles = ({ items }: { items: { handle: string }[] }) => items.map(({ handle }) => handle)

describe('following', () => {
  it('needs no approval and makes friends of two people who follow each other', async () => {
    const { app, signals } = fixture
    expect(await social.follow(OWNER, '@Other')).toEqual({ follows: true, followedBy: false, blocked: false })
    expect(handles(await social.friends(OWNER))).toEqual([])
    expect(await social.follow(OTHER, 'owner')).toEqual({ follows: true, followedBy: true, blocked: false })
    await social.follow(OTHER, 'owner')
    expect(signals).toEqual([
      { to: OTHER, type: 'follow', handle: 'owner' },
      { to: OWNER, type: 'follow', handle: 'other' },
    ])
    expect(handles(await social.friends(OWNER))).toEqual(['other'])
    expect(await app.users.author(OWNER, 'other')).toMatchObject({
      followers: 1,
      following: 1,
      relation: { follows: true, followedBy: true, blocked: false },
    })
    for (const viewer of [null, OTHER]) expect(await app.users.author(viewer, 'other')).toMatchObject({ relation: null })

    expect(await social.unfollow(OWNER, 'other')).toEqual({ follows: false, followedBy: true, blocked: false })
    expect(handles(await social.friends(OTHER))).toEqual([])
    expect(handles(await social.followers(null, 'owner'))).toEqual(['other'])
    expect(handles(await social.following(null, 'owner'))).toEqual([])
  })

  it('survives both people following at once', async () => {
    await Promise.all([social.follow(OWNER, 'other'), social.follow(OTHER, 'owner'), social.follow(OWNER, 'other')])
    expect(await fixture.store.ties.count()).toBe(2)
    expect(handles(await social.friends(OWNER))).toEqual(['other'])
    expect(handles(await social.friends(OTHER))).toEqual(['owner'])
  })

  it('refuses visitors, oneself and unknown people', async () => {
    await rejects(social.follow(null, 'other'), 'unauthenticated')
    await rejects(social.follow(OWNER, 'owner'), 'invalid')
    await rejects(social.follow(OWNER, 'nobody'), 'not-found')
    await rejects(social.followers(null, 'nobody'), 'not-found')
    await rejects(social.friends(null), 'unauthenticated')
  })

  it('pages through many followers without gaps', async () => {
    const { app, store } = fixture
    for (let index = 0; index < 35; index++) {
      const { id } = await app.users.signIn(google(`fan${index}`, { handle: `fan${index}`, acceptedTerms: true }))
      await social.follow(id, 'owner')
    }
    const first = await social.followers(null, 'owner')
    const second = await social.followers(null, 'owner', first.nextCursor)
    expect([first.items.length, second.items.length, second.nextCursor]).toEqual([30, 5, null])
    expect(new Set([...handles(first), ...handles(second)]).size).toBe(35)
    expect(JSON.stringify(first)).not.toContain('@example.com')
    expect(await store.ties.count()).toBe(70)
  })

  it('fills its own feed', async () => {
    const { app, dream } = fixture
    const theirs = await dream('public', '2026-08-03', OTHER)
    await dream('private', '2026-08-04', OTHER)
    expect((await app.dreams.feed(OWNER, null, { following: true })).items).toEqual([])
    await social.follow(OWNER, 'other')
    expect((await app.dreams.feed(OWNER, null, { following: true })).items.map(({ id }) => id)).toEqual([theirs.id])
    await rejects(app.dreams.feed(null, null, { following: true }), 'unauthenticated')
  })
})

describe('blocking', () => {
  it('ends the follows and hides each from the other without a word', async () => {
    const { app, open, dream, signals } = fixture
    const theirs = await dream('public', '2026-08-03', OTHER)
    const place = await dream('public', '2026-08-04', ADMIN)
    const write = (viewer: string, target_id: string, content: string, parent_id?: string) =>
      app.comments.create(viewer, { target_type: 'dream', target_id, content, parent_id })
    const root = await write(OTHER, place.id, '第一則')
    const reply = await write(ADMIN, place.id, '回覆', root.id)
    await social.follow(OWNER, 'other')
    await social.follow(OTHER, 'owner')
    signals.length = 0

    expect(await social.block(OWNER, 'other')).toEqual({ follows: false, followedBy: false, blocked: true })
    expect(signals).toEqual([])
    expect(handles(await social.blocked(OWNER))).toEqual(['other'])
    expect(handles(await social.blocked(OTHER))).toEqual([])
    expect(handles(await social.followers(null, 'owner'))).toEqual([])

    for (const [viewer, hidden] of [[OWNER, theirs.id], [OTHER, open.id]]) {
      expect((await app.dreams.feed(viewer)).items.map(({ id }) => id)).not.toContain(hidden)
      await rejects(app.dreams.get(viewer, hidden), 'not-found')
      await rejects(app.comments.list(viewer, hidden), 'not-found')
      await rejects(write(viewer, hidden, '嗨'), 'not-found')
    }
    expect(await app.users.author(OWNER, 'other')).toMatchObject({ public_dreams: 0, relation: { blocked: true } })
    expect((await app.dreams.listPublic(OWNER, 'other')).items).toEqual([])
    expect(await app.users.author(OTHER, 'owner')).toBeNull()
    await rejects(social.follow(OTHER, 'owner'), 'not-found')
    await rejects(social.followers(OTHER, 'owner'), 'not-found')
    await rejects(social.follow(OWNER, 'other'), 'conflict')

    expect(await app.comments.list(OWNER, place.id)).toMatchObject([
      { id: root.id, author: null, content: '' },
      { id: reply.id, content: '回覆' },
    ])
    expect((await app.dreams.feed(OWNER)).items.find(({ id }) => id === place.id)).toMatchObject({ comment_count: 1 })
    await rejects(write(OWNER, place.id, '回他', root.id), 'invalid')
    expect(await write(OWNER, place.id, '@other @keeper')).toMatchObject({ mentions: [{ handle: 'keeper' }] })
  })

  it('stays while one of the two still blocks', async () => {
    const { app, open } = fixture
    await Promise.all([social.block(OWNER, 'other'), social.block(OTHER, 'owner')])
    expect(await social.unblock(OWNER, 'other')).toMatchObject({ blocked: false })
    await rejects(app.dreams.get(OTHER, open.id), 'not-found')
    await social.unblock(OTHER, 'owner')
    expect(await app.dreams.get(OTHER, open.id)).toMatchObject({ id: open.id })
    expect(await social.follow(OWNER, 'other')).toMatchObject({ follows: true })
  })

  it('wins against a follow at the same moment', async () => {
    await Promise.allSettled([social.follow(OTHER, 'owner'), social.block(OWNER, 'other'), social.follow(OTHER, 'owner')])
    const ties = await fixture.store.ties.find()
    expect(ties).toHaveLength(2)
    expect(ties.some(({ follows, followed_by }) => follows || followed_by)).toBe(false)
    expect(ties.every(({ is_hidden }) => is_hidden)).toBe(true)
  })

  it('outlives an account that is deleted and made again', async () => {
    const { app, store } = fixture
    await social.follow(ADMIN, 'other')
    await social.block(OWNER, 'other')
    await app.users.deleteAccount(OTHER, 'other')
    expect(await store.ties.count()).toBe(2)
    expect(handles(await social.blocked(OWNER))).toEqual([])
    const { id } = await app.users.signIn(google('other', { handle: 'other', acceptedTerms: true }))
    expect(await app.users.author(id, 'owner')).toBeNull()
    await rejects(app.messages.send(id, { handle: 'owner', clientId: 'c', text: '嗨' }), 'conflict')
    await social.unblock(OWNER, 'other')
    expect(await app.users.author(id, 'owner')).toMatchObject({ handle: 'owner' })
  })
})

describe('reports', () => {
  it('reach only admins, with a copy of the reported message', async () => {
    const { app, store } = fixture
    const sent = await app.messages.send(OTHER, { handle: 'owner', clientId: 'c1', text: '討厭的話' })
    await social.report(OWNER, { type: 'message', target: sent.id, reason: 'harassment', note: ' 請看 ' })
    await app.messages.unsend(OTHER, sent.id)
    await social.report(OWNER, { type: 'user', target: 'other', reason: 'spam', note: '' })
    for (const viewer of [null, OWNER]) {
      await expect(social.reports(viewer)).rejects.toThrow()
      await expect(social.resolveReport(viewer, 'x')).rejects.toThrow()
    }
    const { items } = await social.reports(ADMIN)
    expect(items).toHaveLength(2)
    const report = items.find(({ type }) => type === 'message')!
    expect(report).toMatchObject({
      note: '請看',
      reporter: { handle: 'owner' },
      reported: { handle: 'other' },
      message: { text: '討厭的話', attachment: null },
    })
    expect(JSON.stringify(items)).not.toMatch(/user-o|example\.com/)
    await social.resolveReport(ADMIN, report.id)
    await rejects(social.resolveReport(ADMIN, report.id), 'not-found')
    await app.users.deleteAccount(OWNER, 'owner')
    expect((await social.reports(ADMIN)).items).toMatchObject([{ reporter: null, reported: { handle: 'other' } }])
    expect(await store.reports.count({ where: { user_id: OWNER } })).toBe(0)
  })

  it('keep a copy of a comment the reporter can see', async () => {
    const { app, open, secret } = fixture
    const write = (viewer: string, target_id: string) =>
      app.comments.create(viewer, { target_type: 'dream', target_id, content: '@keeper 壞話' })
    const comment = await write(OTHER, open.id)
    const report = { type: 'comment', target: comment.id, reason: 'harassment', note: '' } as const
    await rejects(social.report(OTHER, report), 'not-found')
    await rejects(social.report(OTHER, { ...report, target: (await write(OWNER, secret.id)).id }), 'not-found')
    await social.report(ADMIN, report)
    await app.comments.delete(OTHER, comment.id)
    expect((await social.reports(ADMIN)).items).toMatchObject([
      { type: 'comment', reported: { handle: 'other' }, message: null, comment: { text: '@keeper 壞話', dreamId: open.id } },
    ])
  })

  it('are refused for messages of others and invalid input', async () => {
    const { app } = fixture
    const sent = await app.messages.send(OTHER, { handle: 'owner', clientId: 'c1', text: '嗨' })
    const report = { type: 'message', target: sent.id, reason: 'spam', note: '' } as const
    await rejects(social.report(ADMIN, report), 'not-found')
    await rejects(social.report(OTHER, report), 'not-found')
    await rejects(social.report(OWNER, { ...report, reason: 'x' as 'spam' }), 'invalid')
    await rejects(social.report(OWNER, { ...report, note: 'x'.repeat(501) }), 'invalid')
    await rejects(social.report(OWNER, { ...report, type: 'user', target: 'owner' }), 'invalid')
  })
})

it('keeps the file of a private message out of the works of the other', async () => {
  const { app, store, draw } = fixture
  const message = { id: 'm', thread_id: 't', user_id: OTHER, client_id: 'c', text: '', url: 'drive://photo', attachment: null, once: false, opened_at: '', opened_by: '', created_at: '' }
  await store.commit([save('messages', message)])
  await rejects(app.artworks.finish(OWNER, await draw(), 'drive://photo'), 'forbidden')
})
