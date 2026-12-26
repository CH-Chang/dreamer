import { expect, it, vi } from 'vitest'
import worker from '../src/worker'

const open = (path: string) => {
  const fetch = vi.fn(async (request: Request) => new Response(new URL(request.url).pathname))
  return { fetch, answer: worker.fetch(new Request(`https://dreamer.test${path}`), { ASSETS: { fetch } } as never, {} as never) }
}

it('serves the page on every address', async () => {
  expect(await (await open('/dream/1').answer).text()).toBe('/')
})

it('names the app and the sites that share its passkeys', async () => {
  const env = {
    PUBLIC_ORIGINS: 'https://dreamer.test',
    ALLOWED_ORIGINS: 'https://pages.test,https://localhost,capacitor://localhost',
    ANDROID_CERTIFICATES: 'ab'.repeat(32),
  }
  const read = async (name: string) =>
    (await worker.fetch(new Request(`https://dreamer.test/.well-known/${name}`), env as never, {} as never)).json()
  expect(await read('webauthn')).toEqual({ origins: ['https://dreamer.test', 'https://pages.test'] })
  expect(await read('assetlinks.json')).toEqual([
    {
      relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'],
      target: {
        namespace: 'android_app',
        package_name: 'app.dreamer.journal',
        sha256_cert_fingerprints: [Array(32).fill('AB').join(':')],
      },
    },
  ])
})

it('never answers a missing script with the page', async () => {
  const { fetch, answer } = open('/assets/gone-12345678.js')
  const { status, headers } = await answer
  expect([status, headers.get('Cache-Control')]).toEqual([404, 'no-store'])
  expect(fetch).not.toHaveBeenCalled()
})
