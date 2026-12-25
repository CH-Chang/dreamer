import { afterEach, describe, expect, it, vi } from 'vitest'
import { findServer, normalizeServerUrl } from '../server-address'

const answer = (answers: Record<string, unknown>) =>
  vi.stubGlobal('fetch', async (url: string) => Response.json(answers[new URL(url).pathname] ?? {}))

describe('server address', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    ['dreams.example.com', 'https://dreams.example.com'],
    [' https://dreams.example.com/api/ ', 'https://dreams.example.com'],
    ['localhost:3001', 'http://localhost:3001'],
    ['http://127.0.0.1:3001', 'http://127.0.0.1:3001'],
    ['localhost.example.com', 'https://localhost.example.com'],
  ])('reads %s', (input, address) => expect(normalizeServerUrl(input)).toBe(address))

  it.each([
    ['http://dreams.example.com', 'https'],
    ['ftp://localhost', 'https'],
    ['https://me:secret@example.com', '格式'],
    ['', '格式'],
  ])('refuses "%s"', (input, reason) => expect(() => normalizeServerUrl(input)).toThrow(reason))

  it('accepts a healthy server', async () => {
    answer({ '/api/health': { ok: true }, '/api/config': { googleClientId: 'id', mediaReader: 'reader@example.com' } })
    expect(await findServer('dreams.example.com')).toBe('https://dreams.example.com')
  })

  it('tells another site from an unreachable one', async () => {
    answer({ '/api/health': { ok: true }, '/api/config': { googleClientId: 'id' } })
    await expect(findServer('other.example.com')).rejects.toThrow('這個網址不是夢貘伺服器')
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    await expect(findServer('other.example.com')).rejects.toThrow('連不到伺服器')
  })
})
