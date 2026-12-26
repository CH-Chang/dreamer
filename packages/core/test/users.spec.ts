import { beforeEach, describe, expect, it } from 'vitest'
import { isHandle, pendingSubject, save, suggestHandle, type User } from '../src'
import { ADMIN, google, OTHER, OWNER, rejects, setup, type Fixture } from './setup'

let fixture: Fixture
beforeEach(async () => {
  fixture = await setup()
})

const reason = (promise: Promise<unknown>, expected: string) =>
  expect(promise).rejects.toMatchObject({ code: 'conflict', reason: expected })

describe('sign in', () => {
  it('asks a new user to accept the terms and stores nothing before that', async () => {
    const { app, store } = fixture
    await reason(app.users.signIn(google('new')), 'needs_terms')
    await reason(app.users.signIn(google('new', { acceptedTerms: false })), 'needs_terms')
    expect(await store.users.count()).toBe(3)
    expect(await store.identities.count()).toBe(3)
  })

  it('creates a plain user with safe defaults', async () => {
    const input = google('new', { name: '', photoUrl: 'http://unsafe.example/a.png', acceptedTerms: true })
    const user = await fixture.app.users.signIn({ ...input, role: 'admin' } as typeof input)
    expect(isHandle(user.handle)).toBe(true)
    expect(user).toMatchObject({
      name: user.handle,
      avatar_url: '',
      role: 'user',
      language: 'zh-TW',
      ai_mode: 'system',
      default_visibility: 'public',
      consented_at: fixture.clock.now,
    })
  })

  it('returns an existing user without asking again', async () => {
    const user = await fixture.app.users.signIn(google('keeper', { name: 'Changed' }))
    expect(user).toMatchObject({ id: ADMIN, name: 'keeper', role: 'admin' })
  })

  it('asks an existing user without a consent once and keeps the time', async () => {
    const { app, store, clock } = fixture
    const imported = { ...(await store.users.get(OWNER))!, consented_at: '' }
    await store.commit([save('users', imported)])
    for (const acceptedTerms of [undefined, false]) {
      await reason(app.users.signIn(google('owner', { email: 'moved@example.com', acceptedTerms })), 'needs_consent')
    }
    expect(await store.users.get(OWNER)).toEqual(imported)
    const consented_at = clock.now
    expect(await app.users.signIn(google('owner', { acceptedTerms: true }))).toEqual({ ...imported, consented_at })
    clock.now = '2026-08-11T04:00:00.000Z'
    expect(await app.users.signIn(google('owner', { acceptedTerms: true }))).toMatchObject({ consented_at })
    expect(await app.users.signIn(google('owner'))).toMatchObject({ id: OWNER, consented_at })
  })

  it('takes a free handle and refuses taken, reserved and malformed ones', async () => {
    const { app } = fixture
    const signUp = (handle: string) => app.users.signIn(google('new', { handle, acceptedTerms: true }))
    await reason(signUp('OWNER'), 'handle_taken')
    for (const handle of ['admin', 'ab', '1abc', 'a-b-c', 'a'.repeat(21)]) await rejects(signUp(handle), 'invalid')
    expect(await signUp('@Moon_1')).toMatchObject({ handle: 'moon_1' })
  })

  it('creates one user for parallel first sign-ins', async () => {
    const { app, store } = fixture
    for (const handle of [undefined, 'moon']) {
      const before = await store.users.count()
      const input = google(`new-${handle}`, { handle, acceptedTerms: true })
      const users = await Promise.all([1, 2, 3].map(() => app.users.signIn(input)))
      expect(new Set(users.map(({ id }) => id)).size).toBe(1)
      expect(await store.users.count()).toBe(before + 1)
      expect(await store.identities.count()).toBe(before + 1)
    }
  })

  it('gives a handle to an existing user without one', async () => {
    const { app, store } = fixture
    await store.commit([save('users', { ...(await store.users.get(OWNER))!, handle: '' })])
    const { handle } = await app.users.signIn(google('owner'))
    expect(isHandle(handle)).toBe(true)
    expect(await store.users.get(OWNER)).toMatchObject({ handle })
  })
})

describe('identities', () => {
  const facebook = google('owner', { provider: 'facebook', subject: 'facebook-1' })

  it('never joins accounts because their emails match', async () => {
    const { app } = fixture
    await reason(app.users.signIn(facebook), 'needs_terms')
    await reason(app.users.signIn(google('owner', { subject: 'another' })), 'needs_terms')
    expect(await app.users.signIn({ ...facebook, acceptedTerms: true })).not.toMatchObject({ id: OWNER })
  })

  it('keeps the account when the Google email changes', async () => {
    const { app } = fixture
    expect(await app.users.signIn(google('owner', { email: 'moved@example.com' }))).toMatchObject({
      id: OWNER,
      email: 'moved@example.com',
    })
    expect(await app.users.listIdentities(OWNER)).toMatchObject([{ email: 'moved@example.com' }])
    expect(await app.users.signIn(google('owner', { email: null }))).toMatchObject({ email: 'moved@example.com' })
  })

  it('binds a pending identity once and only with a verified Google email', async () => {
    const { app, store } = fixture
    const [identity] = await store.identities.find({ where: { user_id: OWNER } })
    await store.commit([save('identities', { ...identity, subject: pendingSubject('Owner@example.com') })])
    await reason(app.users.signIn(google('owner', { email: null })), 'needs_terms')
    await reason(app.users.signIn(facebook), 'needs_terms')
    expect(await app.users.signIn(google('owner', { subject: 'first' }))).toMatchObject({ id: OWNER })
    await reason(app.users.signIn(google('owner', { subject: 'second' })), 'needs_terms')
    expect(await app.users.signIn(google('owner', { subject: 'first', email: null }))).toMatchObject({ id: OWNER })
  })

  it('links another provider and refuses an identity of someone else', async () => {
    const { app, store } = fixture
    await rejects(app.users.linkIdentity(null, 'facebook', facebook), 'unauthenticated')
    await app.users.linkIdentity(OWNER, 'facebook', facebook)
    await app.users.linkIdentity(OWNER, 'facebook', facebook)
    await reason(app.users.linkIdentity(OTHER, 'facebook', facebook), 'identity_taken')
    expect(await store.identities.count()).toBe(4)
    expect(await app.users.signIn(facebook)).toMatchObject({ id: OWNER })
  })

  it('unlinks own identities except the last one', async () => {
    const { app } = fixture
    const [first] = await app.users.listIdentities(OWNER)
    await reason(app.users.unlinkIdentity(OWNER, first.id), 'last_identity')
    await app.users.linkIdentity(OWNER, 'facebook', facebook)
    await rejects(app.users.unlinkIdentity(OTHER, first.id), 'not-found')
    await app.users.unlinkIdentity(OWNER, first.id)
    expect(await app.users.listIdentities(OWNER)).toMatchObject([{ provider: 'facebook' }])
    await reason(app.users.signIn(google('owner')), 'needs_terms')
  })
})

describe('handle', () => {
  it('is suggested in a valid form', () => {
    for (let count = 0; count < 50; count++) expect(isHandle(suggestHandle())).toBe(true)
  })

  it('tells whether it is free, counting the own one as free', async () => {
    const { app } = fixture
    expect(await app.users.isHandleFree(null, 'moon')).toBe(true)
    expect(await app.users.isHandleFree(OWNER, 'owner')).toBe(true)
    for (const handle of ['Other', 'admin', 'x']) expect(await app.users.isHandleFree(OWNER, handle)).toBe(false)
  })

  it('changes once every 30 days', async () => {
    const { app, clock } = fixture
    await reason(app.users.update(OWNER, { handle: 'other' }), 'handle_taken')
    expect(await app.users.update(OWNER, { handle: 'Moon' })).toMatchObject({ handle: 'moon', handle_changed_at: clock.now })
    await reason(app.users.update(OWNER, { handle: 'owner' }), 'handle_locked')
    expect(await app.users.update(OWNER, { handle: 'moon', bio: '夢' })).toMatchObject({ bio: '夢' })
    clock.now = '2026-09-09T04:00:00.000Z'
    expect(await app.users.update(OWNER, { handle: 'owner' })).toMatchObject({ handle: 'owner' })
  })

  it('goes to one of two people asking at once', async () => {
    const { app } = fixture
    const results = await Promise.allSettled([OWNER, OTHER].map((id) => app.users.update(id, { handle: 'moon' })))
    expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected'])
  })
})

it('ignores id, role, email and unknown fields in an update', async () => {
  const { app, store } = fixture
  const patch = { name: '新名字', id: ADMIN, role: 'admin', email: 'x@example.com', handle_changed_at: 'x', consented_at: 'x', extra: 1 }
  const before = await store.users.get(OTHER)
  expect(await app.users.update(OTHER, patch)).toEqual({ ...before, name: '新名字' })
  expect(await store.users.get(OTHER)).toEqual({ ...before, name: '新名字' })
  expect(await store.users.get(ADMIN)).toMatchObject({ name: 'keeper' })
})

it('requires a known user to update', async () => {
  await rejects(fixture.app.users.update(null, { name: 'x' }), 'unauthenticated')
  await rejects(fixture.app.users.update('missing', { name: 'x' }), 'unauthenticated')
})

it.each([
  { name: ' ' },
  { handle: 'support' },
  { bio: 'x'.repeat(161) },
  { default_visibility: 'friends' },
  { avatar_url: 'http://lh3.googleusercontent.com/a/b' },
  { avatar_url: 'https://tracker.example/a.png' },
  { avatar_url: 'https://lh3.googleusercontent.com.evil.example/a' },
  { avatar_url: 'https://evil.googleusercontent.com/a' },
  { avatar_url: 'drive://someone-elses' },
  { language: 'fr' },
  { ai_mode: 'free' },
  { custom_gcp_project_id: '../evil' },
])('rejects the profile value %j', async (patch) => {
  await rejects(fixture.app.users.update(OWNER, patch as object), 'invalid')
})

it('allows clearing the avatar and custom project', async () => {
  const { app, avatars } = fixture
  avatars.add(`${OWNER} drive://a`)
  await app.users.update(OWNER, { avatar_url: 'drive://a', custom_gcp_project_id: 'my-project' })
  expect(await app.users.update(OWNER, { avatar_url: '', custom_gcp_project_id: '' })).toMatchObject({
    avatar_url: '',
    custom_gcp_project_id: '',
  })
})

it('shows an author with public fields and the number of public dreams only', async () => {
  const { app } = fixture
  const author = { handle: 'owner', name: 'owner', avatar_url: '', bio: '', public_dreams: 1, followers: 0, following: 0 }
  const relation = { follows: false, followedBy: false, blocked: false }
  for (const viewer of [null, OWNER]) {
    expect(await app.users.author(viewer, '@Owner')).toEqual({ ...author, relation: null })
  }
  expect(await app.users.author(OTHER, '@Owner')).toEqual({ ...author, relation })
  expect(await app.users.author(null, 'missing')).toBeNull()
  expect(await app.users.author(null, OWNER)).toBeNull()
})

it('shows the handle in place of a missing name or an email', async () => {
  const { app, store } = fixture
  const user = (await store.users.get(OWNER)) as User
  for (const name of ['', ' ', 'Owner@example.com']) {
    await store.commit([save('users', { ...user, name })])
    expect(await app.users.author(null, 'owner')).toMatchObject({ name: 'owner' })
  }
})
