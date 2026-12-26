import { describe, expect, it, vi } from 'vitest'
import type { FeedPage } from '@dreamer/core'
import { createMemoryCounters } from '@dreamer/storage/memory'
import { createHarness } from './harness'

describe('procedures', () => {
  it('lets anonymous visitors read public dreams only', async () => {
    const { post, signIn, createDream } = createHarness()
    const alice = await signIn('alice')
    const open = await createDream(alice, 'public', '2026-12-01')
    const hidden = await createDream(alice, 'private', '2026-12-02')

    const feed = (await (await post('dreams/feed', [])).json()) as FeedPage
    expect(feed.items.map(({ id }) => id)).toEqual([open.id])
    expect((await post('dreams/get', [open.id])).status).toBe(200)
    expect((await post('dreams/get', [hidden.id])).status).toBe(404)
    expect((await post('dreams/listAll', [])).status).toBe(401)
    expect(await (await post('users/profile', [])).json()).toBeNull()
  })

  it('shows an author page to anonymous visitors without private dreams', async () => {
    const { post, signIn, createDream } = createHarness()
    const alice = await signIn('alice')
    const open = await createDream(alice, 'public', '2026-12-01')
    await createDream(alice, 'private', '2026-12-02')
    const page = (await (await post('dreams/listPublic', ['alice'])).json()) as FeedPage
    expect(page.items.map(({ id }) => id)).toEqual([open.id])
    const author = await (await post('users/author', ['alice'])).json()
    expect(author).toMatchObject({ name: 'alice', public_dreams: 1 })
    expect(author).not.toHaveProperty('custom_gcp_project_id')
  })

  it('keeps edits and unused category names of a public dream from visitors and other users', async () => {
    const { post, signIn, call, createDream } = createHarness()
    const alice = await signIn('alice')
    const dream = await createDream(alice)
    await call('dreams/update', [dream.id, { description: '改過' }], alice)
    await call('categories/create', [{ name: '祕密' }], alice)
    for (const session of [undefined, await signIn('bob')]) {
      expect((await post('dreams/history', [dream.id], session)).status).toBe(404)
      expect(await (await post('categories/list', ['alice'], session)).json()).toEqual([])
    }
    expect(await call('dreams/history', [dream.id], alice)).toHaveLength(1)
    expect(await call('categories/list', [], alice)).toHaveLength(1)
  })

  it('exposes only listed methods', async () => {
    const { post, signIn } = createHarness()
    const alice = await signIn('alice')
    const serverOnly = ['claim', 'setSystemOperation', 'getOperation', 'canView', 'markLost'].map((name) => `artworks/${name}`)
    for (const path of [...serverOnly, 'messages/accessTo', 'rateLimits/takeText', 'users/signIn', 'users/linkIdentity', 'users/unlinkIdentity', 'users/get', 'constructor/name', 'dreams/toString', 'dreams/__proto__']) {
      expect((await post(path, [], alice)).status, path).toBe(404)
    }
  })

  it('refuses extra arguments and drops fields a client may not set', async () => {
    const { post, signIn, call } = createHarness()
    const alice = await signIn('alice')
    expect((await post('dreams/listAll', ['bob@example.com'], alice)).status).toBe(400)
    expect((await post('dreams/get', [{ $ne: null }], alice)).status).toBe(400)
    const patch = { name: 'Alice', role: 'admin', email: 'bob@example.com' }
    expect(await call('users/update', [patch], alice)).toMatchObject({ role: 'user', email: 'alice@example.com' })
  })

  it('offers no way to become an administrator', async () => {
    const { post, enter, signIn, store } = createHarness()
    const role = 'admin'
    const session = { provider: 'google', credential: 'eve', handle: 'eve', acceptedTerms: true, role, user: { role } }
    expect(await (await enter(session)).json()).toMatchObject({ user: { role: 'user' } })
    const eve = await signIn('eve')
    await enter({ ...session, id: eve.user.id })
    expect((await post('users/update', [{ role, bio: 'x' }], eve)).status).toBe(200)
    expect((await post('users/save', [{ ...eve.user, role }], eve)).status).toBe(404)
    const limit = { type: 'comic', scope: 'eve', daily_limit: 99, monthly_limit: 99 }
    expect((await post('rateLimits/save', [limit], eve)).status).toBe(403)
    expect((await post('rateLimits/saveSite', ['comic', { daily_limit: 99, monthly_limit: 999 }], eve)).status).toBe(403)
    expect((await post('rateLimits/listSite', [], eve)).status).toBe(403)
    expect(await store.users.get(eve.user.id)).toMatchObject({ role: 'user', bio: 'x' })
  })

  it('maps domain errors to a status, a message and nothing else', async () => {
    const { post, signIn, createDream } = createHarness()
    const alice = await signIn('alice')
    const bob = await signIn('bob')
    const dream = await createDream(alice)
    const response = await post('dreams/delete', [dream.id], bob)
    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ message: expect.any(String) })
    expect((await post('dreams/get', ['missing'], alice)).status).toBe(404)
  })

  it('hides unexpected failures', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const counters = createMemoryCounters()
    const { signIn, post } = createHarness({ counters })
    const alice = await signIn('alice')
    vi.spyOn(counters, 'take').mockRejectedValue(new Error('secret table name'))
    const response = await post('dreams/feed', [], alice)
    expect(response.status).toBe(500)
    expect(await response.text()).not.toContain('secret')
    log.mockRestore()
  })

  it('refuses other content types and oversized bodies with JSON errors', async () => {
    const { app, post, signIn } = createHarness()
    const alice = await signIn('alice')
    const form = await app.request('/api/dreams/feed', { method: 'POST', body: '[]' })
    expect(form.status).toBe(415)
    expect(await form.json()).toEqual({ message: '僅接受 JSON' })
    const large = await post('users/update', [{ name: 'x'.repeat(300_000) }], alice)
    expect(large.status).toBe(413)
    expect(await large.json()).toEqual({ message: '內容過大' })
  })

  it('stops an oversized body that declares no length', async () => {
    const { app } = createHarness()
    const chunk = new Uint8Array(100_000).fill(32)
    const body = new ReadableStream({
      pull: (controller) => controller.enqueue(chunk),
    })
    const response = await app.request('/api/dreams/feed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      duplex: 'half',
    } as RequestInit)
    expect(response.status).toBe(413)
  })

  it('publishes the settings a browser needs', async () => {
    const response = await createHarness().get('config')
    expect(await response.json()).toEqual({
      googleClientId: 'client',
      mediaReader: 'reader@example.iam.gserviceaccount.com',
      viewOnce: true,
    })
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})
