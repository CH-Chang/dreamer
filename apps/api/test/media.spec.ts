import { describe, expect, it, vi } from 'vitest'
import type { Dream } from '@dreamer/core'
import { createHarness, openStream, readInTwoSteps } from './harness'

async function withFile(visibility: Dream['visibility']) {
  const harness = createHarness()
  const alice = await harness.signIn('alice')
  const dream = await harness.createDream(alice, visibility)
  const artwork = await harness.begin(alice, dream.id)
  await harness.call('artworks/finish', [artwork.id, 'drive://file-1'], alice)
  harness.upstream.respond = () => new Response('image', { headers: { 'Content-Type': 'image/png' } })
  return { ...harness, alice }
}

describe('media', () => {
  it('shows files of public dreams to anyone with safe headers', async () => {
    const { get, calls } = await withFile('public')
    const response = await get('media/file-1', undefined, { Origin: 'https://pages.example' })
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('image')
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(response.headers.get('cache-control')).toBe('private, max-age=3600')
    expect(response.headers.get('vary')).toBe('Authorization, Cookie, Origin')
    expect(calls[0].url).toBe('https://www.googleapis.com/drive/v3/files/file-1?alt=media&supportsAllDrives=true')
    expect(calls[0].headers.get('authorization')).toBe('Bearer service-token')
  })

  it('shows files of private dreams to the owner only', async () => {
    const { get, signIn, alice, calls } = await withFile('private')
    expect((await get('media/file-1')).status).toBe(404)
    expect((await get('media/file-1', await signIn('bob'))).status).toBe(404)
    expect((await get('media/unknown', alice)).status).toBe(404)
    expect(calls).toHaveLength(0)
    expect((await get('media/file-1', alice)).status).toBe(200)
    expect((await get('media/file-1', undefined, { cookie: alice.cookie })).status).toBe(401)
  })

  it('refuses ids that could change the upstream path', async () => {
    const { get, calls } = await withFile('public')
    for (const id of ['a.b', 'a%2Fb', '%3Fx']) expect((await get(`media/${id}`)).status, id).toBe(400)
    expect(calls).toHaveLength(0)
  })

  it('passes chunks on before the file is complete', async () => {
    const { get, upstream } = await withFile('public')
    const { body, finish } = openStream('first')
    upstream.respond = () => new Response(body, { headers: { 'Content-Type': 'video/mp4' } })
    const parts = await readInTwoSteps(await get('media/file-1'), () => finish('last'))
    expect(parts).toEqual({ first: 'first', rest: 'last' })
  })

  it('passes valid ranges through and drops malformed ones', async () => {
    const { get, upstream, calls } = await withFile('public')
    upstream.respond = () =>
      new Response('part', {
        status: 206,
        headers: { 'Content-Type': 'video/mp4', 'Content-Length': '4', 'Content-Range': 'bytes 0-3/10' },
      })
    const response = await get('media/file-1', undefined, { Range: 'bytes=0-3' })
    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 0-3/10')
    expect(response.headers.get('content-length')).toBe('4')
    await get('media/file-1', undefined, { Range: 'bytes=0-1,4-5' })
    expect(calls.map(({ headers }) => headers.get('range'))).toEqual(['bytes=0-3', null])
  })

  it('refuses other types and hides upstream details', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { get, upstream } = await withFile('public')
    for (const type of ['text/html', 'image/svg+xml', 'application/pdf']) {
      upstream.respond = () => new Response('<script>', { headers: { 'Content-Type': type } })
      expect((await get('media/file-1')).status, type).toBe(415)
    }
    for (const [status, expected] of [[404, 404], [403, 502], [416, 416], [500, 502]]) {
      upstream.respond = () => new Response('secret project', { status })
      const response = await get('media/file-1')
      expect(response.status).toBe(expected)
      expect(await response.text()).not.toContain('secret')
    }
    log.mockRestore()
  })
})

describe('profile pictures', () => {
  async function choose(answer: () => Response) {
    const harness = createHarness()
    const alice = await harness.signIn('alice')
    harness.upstream.respond = answer
    const response = await harness.post('users/update', [{ avatar_url: 'drive://face' }], alice)
    return { ...harness, alice, response }
  }

  it('must carry the mark of their owner', async () => {
    let mark = ''
    const file = (mimeType: string) => () => Response.json({ mimeType, properties: { dreamerAvatar: mark } })
    const { response: strange, calls, get, post, alice, upstream } = await choose(file('image/webp'))
    expect(strange.status).toBe(400)
    expect(calls[0].url).toContain('/files/face?fields=mimeType,properties')
    expect((await get('media/face')).status).toBe(404)
    mark = alice.user.id
    upstream.respond = file('application/pdf')
    expect((await post('users/update', [{ avatar_url: 'drive://face' }], alice)).status).toBe(400)
    upstream.respond = file('image/webp')
    expect((await post('users/update', [{ avatar_url: 'drive://face' }], alice)).status).toBe(200)
  })

  it('are refused when Drive does not know them', async () => {
    expect((await choose(() => new Response('', { status: 404 }))).response.status).toBe(400)
  })
})

describe('thumbnails', () => {
  const link = 'https://lh3.googleusercontent.com/drive-storage/abc=s220'
  const path = 'media/file-1?size=thumb'

  async function withThumbnail(file: { mimeType: string; thumbnailLink?: string }, picture?: () => Response) {
    const harness = await withFile('public')
    harness.upstream.respond = ({ url }) => {
      if (url.includes('fields=')) return Response.json(file)
      if (url.includes('alt=media')) return new Response('full', { headers: { 'Content-Type': file.mimeType } })
      if (picture) return picture()
      throw new Error(`Unexpected request to ${url}`)
    }
    return harness
  }

  it('streams a small picture with the token and without following redirects', async () => {
    const { body, finish } = openStream('first')
    const picture = () => new Response(body, { headers: { 'Content-Type': 'image/jpeg' } })
    const { get, calls } = await withThumbnail({ mimeType: 'video/mp4', thumbnailLink: link }, picture)
    const response = await get(path)
    expect(response.headers.get('content-type')).toBe('image/jpeg')
    expect(response.headers.get('cache-control')).toBe('private, max-age=86400')
    expect(await readInTwoSteps(response, () => finish('last'))).toEqual({ first: 'first', rest: 'last' })
    expect(calls.map(({ url }) => url)).toEqual([
      'https://www.googleapis.com/drive/v3/files/file-1?fields=mimeType,thumbnailLink&supportsAllDrives=true',
      'https://lh3.googleusercontent.com/drive-storage/abc=w480',
    ])
    expect(calls[1].headers.get('authorization')).toBe('Bearer service-token')
    expect(calls[1].redirect).toBe('manual')
  })

  it('checks access before asking Drive', async () => {
    const { get, alice, calls } = await withFile('private')
    expect((await get(path)).status).toBe(404)
    expect((await get(path, undefined, { cookie: alice.cookie })).status).toBe(401)
    expect(calls).toHaveLength(0)
  })

  it('never sends the token or a request to other hosts', async () => {
    for (const thumbnailLink of [
      'http://lh3.googleusercontent.com/a=s220',
      'https://googleusercontent.com.evil.test/a',
      'https://lh3.googleusercontent.com.evil.test/a',
      'https://user:pass@lh3.googleusercontent.com/a',
      'https://evilgoogleusercontent.com/a',
      'https://lh3.googleusercontent.com@evil.example/a',
      'https://lh3.googleusercontent.com:8443/a',
      'broken',
    ]) {
      const { get, calls } = await withThumbnail({ mimeType: 'image/png', thumbnailLink })
      expect(await (await get(path)).text(), thumbnailLink).toBe('full')
      expect(calls.every(({ url }) => url.startsWith('https://www.googleapis.com/'))).toBe(true)
    }
  })

  it('falls back to the full image, or to 404 for a video', async () => {
    const redirect = { status: 302, headers: { Location: 'https://evil.test/a', 'Content-Type': 'image/png' } }
    const answers = [401, 403, 404].map((status) => ({ status }))
    for (const answer of [null, redirect, ...answers]) {
      const thumbnailLink = answer ? link : undefined
      const picture = () => new Response('no', answer!)
      const image = await withThumbnail({ mimeType: 'image/png', thumbnailLink }, picture)
      expect(await (await image.get(path)).text()).toBe('full')
      const video = await withThumbnail({ mimeType: 'video/mp4', thumbnailLink }, picture)
      expect((await video.get(path)).status).toBe(404)
      expect([...image.calls, ...video.calls].some(({ url }) => url.includes('evil.test'))).toBe(false)
    }
  })
})
