import { checkForUpdate, isAllowedDownloadUrl, isNewerVersion } from '../app-update'

afterEach(() => vi.restoreAllMocks())

describe('isNewerVersion', () => {
  it.each([
    ['v1.0.5', 'v1.0.4', true],
    ['v1.0.5', '1.0.4', true],
    ['v1.1.0', 'v1.0.9', true],
    ['v2.0', 'v1.9.9', true],
    ['v1.0.4', 'v1.0.4', false],
    ['v1.0.3', 'v1.0.4', false],
    ['v1.0.0', '1.0', false],
    ['draft', '1.0.0', false],
    ['v1.0.5', 'unknown', false],
  ])('compares %s against %s as %s', (latest, current, expected) => {
    expect(isNewerVersion(latest, current)).toBe(expected)
  })
})

describe('isAllowedDownloadUrl', () => {
  it.each([
    ['https://github.com/CH-Chang/dreamer/releases/download/v1.0.5/dreamer-v1.0.5.apk', true],
    ['https://objects.githubusercontent.com/file.apk', true],
    ['https://release-assets.githubusercontent.com/file.apk', true],
    ['https://github.com/other/repo/releases/download/v1.0.5/app.apk', false],
    ['http://github.com/CH-Chang/dreamer/releases/download/v1.0.5/dreamer-v1.0.5.apk', false],
    ['https://evil.example/dreamer.apk', false],
    ['not-a-url', false],
  ])('checks %s as %s', (url, expected) => {
    expect(isAllowedDownloadUrl(url)).toBe(expected)
  })
})

describe('checkForUpdate', () => {
  it('returns the matching release apk when newer', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          tag_name: 'v1.0.5',
          assets: [
            { name: 'dreamer-v1.0.5-debug.apk', browser_download_url: 'https://github.com/CH-Chang/dreamer/releases/download/v1.0.5/dreamer-v1.0.5-debug.apk' },
            { name: 'dreamer-v1.0.5.apk', browser_download_url: 'https://github.com/CH-Chang/dreamer/releases/download/v1.0.5/dreamer-v1.0.5.apk' },
          ],
        }),
        { status: 200 },
      ),
    )
    expect(await checkForUpdate('v1.0.4')).toEqual({
      status: 'update',
      update: {
        version: 'v1.0.5',
        url: 'https://github.com/CH-Chang/dreamer/releases/download/v1.0.5/dreamer-v1.0.5.apk',
      },
    })
  })

  it('distinguishes up-to-date from untrusted or failed responses', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          tag_name: 'v1.0.4',
          assets: [{ name: 'dreamer-v1.0.4.apk', browser_download_url: 'https://github.com/CH-Chang/dreamer/releases/download/v1.0.4/dreamer-v1.0.4.apk' }],
        }),
        { status: 200 },
      ),
    )
    expect(await checkForUpdate('v1.0.4')).toEqual({ status: 'up-to-date' })

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          tag_name: 'v1.0.6',
          assets: [{ name: 'dreamer-v1.0.6.apk', browser_download_url: 'https://evil.example/dreamer-v1.0.6.apk' }],
        }),
        { status: 200 },
      ),
    )
    expect(await checkForUpdate('v1.0.4')).toEqual({ status: 'error' })

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }))
    expect(await checkForUpdate('v1.0.4')).toEqual({ status: 'error' })

    fetchMock.mockRejectedValueOnce(new Error('offline'))
    expect(await checkForUpdate('v1.0.4')).toEqual({ status: 'error' })
  })
})
