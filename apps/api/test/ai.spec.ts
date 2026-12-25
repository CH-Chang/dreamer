import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TEXT_DAILY_LIMIT, type Artwork } from '@dreamer/core'
import { createHarness, openStream, readInTwoSteps, sign } from './harness'

const textAnswer = (text: string) => Response.json({ candidates: [{ content: { parts: [{ text }] } }] })

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))
afterEach(() => void vi.restoreAllMocks())

describe('text', () => {
  it('returns titles and polished text', async () => {
    const { post, signIn, upstream, calls } = createHarness()
    const alice = await signIn('alice')
    upstream.respond = () => textAnswer('1. 月海\n2. 潮聲\n3. 夜航')
    expect(await (await post('ai/titles', { description: '海' }, alice)).json()).toEqual({
      titles: ['月海', '潮聲', '夜航'],
    })
    upstream.respond = () => textAnswer('潤飾後')
    expect(await (await post('ai/polish', { text: '原文' }, alice)).json()).toEqual({ text: '潤飾後' })
    expect(new URL(calls[0].url).hostname).toBe('aiplatform.googleapis.com')
  })

  it('needs a login and a text', async () => {
    const { post, signIn, calls } = createHarness()
    const alice = await signIn('alice')
    for (const path of ['ai/titles', 'ai/polish', 'ai/artworks/x', 'ai/artworks/x/check']) {
      expect((await post(path, { text: '海', description: '海' })).status, path).toBe(401)
    }
    expect((await post('ai/polish', { text: ' ' }, alice)).status).toBe(400)
    expect(calls).toHaveLength(0)
  })

  it('has one daily cap per user across titles and polish, reset at midnight in Taipei', async () => {
    let time = Date.parse('2099-01-01T15:59:00Z')
    const now = () => new Date(time)
    const { signIn, send, upstream, calls } = createHarness({ now })
    upstream.respond = () => textAnswer('好')
    const alice = await signIn('alice')
    const bob = await signIn('bob')
    const ask = async (path: string, session: typeof alice) => {
      const body = JSON.stringify({ text: '海', description: '海' })
      return (await send(path, body, await sign(path, body, session, { date: now().toISOString() }))).status
    }
    for (let count = 0; count < TEXT_DAILY_LIMIT; count++) {
      expect(await ask(count % 2 ? 'ai/titles' : 'ai/polish', alice)).toBe(200)
    }
    expect(await ask('ai/polish', alice)).toBe(429)
    expect(calls).toHaveLength(TEXT_DAILY_LIMIT)
    expect(await ask('ai/polish', bob)).toBe(200)
    time += 60_000
    expect(await ask('ai/polish', alice)).toBe(200)
  })

  it('hides upstream failures', async () => {
    const { post, signIn, upstream } = createHarness()
    const alice = await signIn('alice')
    for (const respond of [
      () => new Response('secret project', { status: 403 }),
      () => Promise.reject(new Error('secret host')),
      () => textAnswer(''),
    ]) {
      upstream.respond = respond
      const response = await post('ai/polish', { text: '海' }, alice)
      expect(response.status).toBe(502)
      expect(await response.text()).not.toContain('secret')
    }
  })
})

describe('artworks', () => {
  async function withArtwork(kind: Artwork['kind'], mode: Artwork['mode'] = 'system') {
    const harness = createHarness()
    const alice = await harness.signIn('alice')
    if (mode === 'custom') await harness.call('users/update', [{ custom_gcp_project_id: 'alice-project' }], alice)
    const dream = await harness.createDream(alice)
    const artwork = await harness.begin(alice, dream.id, kind, mode)
    const path = `ai/artworks/${artwork.id}`
    const status = async () => (await harness.store.artworks.get(artwork.id))!.status
    return { ...harness, alice, dream, artwork, path, status }
  }

  it('passes a comic on before the answer is complete', async () => {
    const { post, upstream, calls, path, alice } = await withArtwork('comic')
    const { body, finish } = openStream('{"candidates":')
    upstream.respond = () => new Response(body)
    const response = await post(path, {}, alice)
    expect(response.headers.get('content-type')).toBe('application/json')
    expect(await readInTwoSteps(response, () => finish('[]}'))).toEqual({ first: '{"candidates":', rest: '[]}' })
    expect(calls[0].url).toContain('/projects/dreamer-test/locations/global/')
    expect(JSON.stringify(calls[0].body)).toContain('海底的月亮')
  })

  it('starts a video once and streams each check', async () => {
    const { post, upstream, calls, path, alice } = await withArtwork('video')
    expect((await post(`${path}/check`, {}, alice)).status).toBe(409)
    upstream.respond = () => Response.json({ name: 'operations/1' })
    expect(await (await post(path, {}, alice)).json()).toEqual({ started: true })
    expect((await post(path, {}, alice)).status).toBe(409)

    const { body, finish } = openStream('{"done":')
    upstream.respond = () => new Response(body)
    const check = await post(`${path}/check`, {}, alice)
    expect(await readInTwoSteps(check, () => finish('true}'))).toEqual({ first: '{"done":', rest: 'true}' })
    expect(calls).toHaveLength(2)
    expect(calls[1].body).toEqual({ operationName: 'operations/1' })
    expect(new URL(calls[1].url).hostname).toBe('us-central1-aiplatform.googleapis.com')
  })

  it('tells an expired video apart from a passing fault', async () => {
    const { post, upstream, path, alice, status } = await withArtwork('video')
    upstream.respond = () => Response.json({ name: 'operations/1' })
    await post(path, {}, alice)
    for (const [answer, expected] of [[404, 410], [401, 502], [403, 502], [429, 502], [500, 502]]) {
      upstream.respond = () => new Response('secret project', { status: answer })
      const response = await post(`${path}/check`, {}, alice)
      expect(response.status, String(answer)).toBe(expected)
      expect(await response.text()).not.toContain('secret')
    }
    expect(await status()).toBe('generating')
  })

  it('calls Vertex once for simultaneous requests', async () => {
    const { post, upstream, calls, path, alice } = await withArtwork('comic')
    upstream.respond = () => Response.json({})
    const responses = await Promise.all([1, 2, 3].map(() => post(path, {}, alice)))
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409, 409])
    expect(calls).toHaveLength(1)
  })

  it('fails the artwork and returns the quota when Vertex refuses or is unreachable', async () => {
    for (const kind of ['comic', 'video'] as const) {
      for (const respond of [
        () => new Response('secret project', { status: 429 }),
        () => Promise.reject(new Error('secret host')),
      ]) {
        const { post, call, upstream, path, alice, status } = await withArtwork(kind)
        upstream.respond = respond
        const response = await post(path, {}, alice)
        expect(response.status).toBe(502)
        expect(await response.text()).not.toContain('secret')
        expect(await status()).toBe('failed')
        expect(await call('artworks/usage', [kind], alice)).toMatchObject({ daily: 0 })
      }
    }
  })

  it('keeps counting a generated comic that the browser reports as failed', async () => {
    const { post, call, upstream, artwork, path, alice } = await withArtwork('comic')
    upstream.respond = () => Response.json({})
    await post(path, {}, alice)
    await call('artworks/fail', [artwork.id], alice)
    expect(await call('artworks/usage', ['comic'], alice)).toMatchObject({ daily: 1 })
  })

  it('stores the operation of custom videos only', async () => {
    const custom = await withArtwork('video', 'custom')
    await custom.call('artworks/setOperation', [custom.artwork.id, 'operations/1'], custom.alice)
    const system = await withArtwork('video')
    expect((await system.post('artworks/setOperation', [system.artwork.id, 'operations/1'], system.alice)).status).toBe(400)
  })

  it('fails a video that starts without an operation', async () => {
    const { post, upstream, path, alice, status } = await withArtwork('video')
    upstream.respond = () => Response.json({})
    expect((await post(path, {}, alice)).status).toBe(502)
    expect(await status()).toBe('failed')
  })

  it('serves the owner in system mode only', async () => {
    const { post, signIn, path, calls } = await withArtwork('comic')
    expect((await post(path, {}, await signIn('bob'))).status).toBe(403)
    const custom = await withArtwork('comic', 'custom')
    expect((await custom.post(custom.path, {}, custom.alice)).status).toBe(400)
    expect([...calls, ...custom.calls]).toHaveLength(0)
  })

  it('answers 429 when the quota is used up', async () => {
    const { post, begin, alice, dream, upstream } = await withArtwork('video')
    upstream.respond = () => Response.json({ name: 'operations/1' })
    for (let count = 0; count < 5; count++) {
      expect((await post(`ai/artworks/${(await begin(alice, dream.id, 'video')).id}`, {}, alice)).status).toBe(200)
    }
    const input = { dreamId: dream.id, kind: 'video', mode: 'system', withCharacter: false }
    expect((await post('artworks/begin', [input], alice)).status).toBe(429)
  })
})

describe('chosen models', () => {
  const omni = { model: 'gemini-omni-1.2-flash', options: { seconds: '10', resolution: '1080p', ratio: '9:16' } }

  async function withAdmin() {
    const harness = createHarness()
    const alice = await harness.signIn('alice')
    const root = await harness.signIn('keeper')
    await harness.promote(root)
    const dream = await harness.createDream(alice)
    const film = () => harness.begin(alice, dream.id, 'video')
    return { ...harness, alice, root, dream, film }
  }

  it('are saved by an admin and refused outside the catalogue', async () => {
    const { post, call, alice, root } = await withAdmin()
    expect((await post('models/save', ['video', omni], alice)).status).toBe(403)
    for (const choice of [
      { ...omni, model: 'veo-2.0-generate-001' },
      { ...omni, options: { ...omni.options, resolution: '4k' } },
      { ...omni, options: { ...omni.options, storageUri: 'gs://x' } },
    ]) {
      expect((await post('models/save', ['video', choice], root)).status).toBe(400)
    }
    await call('models/save', ['video', omni], root)
    expect(await call('models/list', [], alice)).toMatchObject({ video: omni, text: { model: 'gemini-3.5-flash' } })
  })

  it('answer text from the next request on', async () => {
    const { post, call, alice, root, upstream, calls } = await withAdmin()
    upstream.respond = () => textAnswer('好')
    await call('models/save', ['text', { model: 'gemini-3.8-flash', options: {} }], root)
    expect((await post('ai/polish', { text: '海' }, alice)).status).toBe(200)
    expect(calls[0].url).toContain('/locations/global/publishers/google/models/gemini-3.8-flash:generateContent')
  })

  it('leave a video that already started with its own model', async () => {
    const { post, call, alice, root, film, upstream, calls } = await withAdmin()
    const [first, second] = [await film(), await film()]
    upstream.respond = () => Response.json({ name: 'operations/1' })
    await post(`ai/artworks/${first.id}`, {}, alice)
    await call('models/save', ['video', omni], root)
    await post(`ai/artworks/${second.id}`, {}, alice)
    await post(`ai/artworks/${first.id}/check`, {}, alice)
    expect(calls).toHaveLength(3)
    for (const { url } of calls) expect(url).toContain('/models/veo-3.1-fast-generate-001:')
  })

  it('start an Omni video in the background and stream each check', async () => {
    const { post, call, alice, root, film, upstream, calls } = await withAdmin()
    await call('models/save', ['video', omni], root)
    const path = `ai/artworks/${(await film()).id}`
    upstream.respond = () => Response.json({ id: 'v1_abc', status: 'in_progress', object: 'interaction' })
    expect(await (await post(path, {}, alice)).json()).toEqual({ started: true })
    expect(calls[0]).toMatchObject({ method: 'POST', body: { model: omni.model, background: true } })

    const { body, finish } = openStream('{"status":')
    upstream.respond = () => new Response(body)
    const check = await post(`${path}/check`, {}, alice)
    expect(await readInTwoSteps(check, () => finish('"completed"}'))).toEqual({
      first: '{"status":',
      rest: '"completed"}',
    })
    expect(calls[1]).toMatchObject({ method: 'GET', body: undefined })
    expect(calls[1].url).toMatch(/\/v1beta1\/projects\/dreamer-test\/locations\/global\/interactions\/v1_abc$/)
  })

  it.each([
    [404, '已停用'],
    [403, '權限'],
  ])('tell only an admin why Google answers %i', async (status, reason) => {
    const { post, alice, root, upstream } = await withAdmin()
    upstream.respond = () => new Response('secret project', { status })
    const messageFor = async (session: typeof alice) => {
      const response = await post('ai/polish', { text: '海' }, session)
      expect(response.status).toBe(502)
      return ((await response.json()) as { message: string }).message
    }
    expect(await messageFor(root)).toMatch(new RegExp(`gemini-3.5-flash .*${reason}|${reason}.*gemini-3.5-flash`))
    expect(await messageFor(alice)).toBe('AI 服務暫時無法使用，請稍後再試')
  })
})
