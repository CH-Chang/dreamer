import { beforeEach, expect, it } from 'vitest'
import { ADMIN, OWNER, rejects, setup, type Fixture } from './setup'

let fixture: Fixture
beforeEach(async () => {
  fixture = await setup()
})

const input = { type: 'video', scope: 'system', daily_limit: 1, monthly_limit: 2 } as const

it('is managed by admins only', async () => {
  const { rateLimits } = fixture.app
  const { id } = await rateLimits.save(ADMIN, input)
  for (const [viewer, code] of [
    [null, 'unauthenticated'],
    [OWNER, 'forbidden'],
  ] as const) {
    await rejects(rateLimits.list(viewer), code)
    await rejects(rateLimits.save(viewer, input), code)
    await rejects(rateLimits.delete(viewer, id), code)
    await rejects(rateLimits.listSite(viewer), code)
    await rejects(rateLimits.saveSite(viewer, 'comic', { daily_limit: 1, monthly_limit: 2 }), code)
  }
  await rateLimits.delete(ADMIN, id)
  expect(await rateLimits.list(ADMIN)).toEqual([])
  await rejects(rateLimits.delete(ADMIN, id), 'not-found')
})

it('keeps one limit per kind and scope', async () => {
  const { rateLimits } = fixture.app
  const first = await rateLimits.save(ADMIN, input)
  const second = await rateLimits.save(ADMIN, { ...input, daily_limit: 9 })
  expect(second).toEqual({ ...first, daily_limit: 9 })
  await rateLimits.save(ADMIN, { ...input, type: 'comic' })
  expect(await rateLimits.list(ADMIN)).toHaveLength(2)
})

it('names a user by handle and follows handle changes', async () => {
  const { app, store } = fixture
  const { id } = await app.rateLimits.save(ADMIN, { ...input, scope: 'owner' })
  expect(await store.rateLimits.get(id)).toMatchObject({ scope: OWNER })
  expect(await app.rateLimits.list(ADMIN)).toMatchObject([{ scope: 'owner' }])
  await app.users.update(OWNER, { handle: 'renamed' })
  expect(await app.rateLimits.list(ADMIN)).toMatchObject([{ scope: 'renamed' }])
  expect(await app.artworks.usage(OWNER, 'video')).toMatchObject({ daily_limit: 1, monthly_limit: 2 })
  await rejects(app.rateLimits.save(ADMIN, { ...input, scope: 'nobody' }), 'not-found')
})

it('refuses a wrong kind or cap for the site', async () => {
  const { rateLimits } = fixture.app
  await rejects(rateLimits.saveSite(ADMIN, 'song' as 'comic', { daily_limit: 1, monthly_limit: 2 }), 'invalid')
  await rejects(rateLimits.saveSite(ADMIN, 'comic', { daily_limit: -1, monthly_limit: 2 }), 'invalid')
  await rejects(rateLimits.saveSite(ADMIN, 'comic', { daily_limit: 1, monthly_limit: -1 }), 'invalid')
  await rejects(rateLimits.save(ADMIN, { ...input, scope: '*' }), 'not-found')
})

it.each([{ type: 'song' }, { scope: '' }, { daily_limit: -1 }, { monthly_limit: 1.5 }])('rejects %j', async (fields) => {
  await rejects(fixture.app.rateLimits.save(ADMIN, { ...input, ...fields } as typeof input), 'invalid')
})
