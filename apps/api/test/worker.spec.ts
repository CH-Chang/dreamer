import { expect, it, vi } from 'vitest'
import worker from '../src/worker'

const open = (path: string) => {
  const fetch = vi.fn(async (request: Request) => new Response(new URL(request.url).pathname))
  return { fetch, answer: worker.fetch(new Request(`https://dreamer.test${path}`), { ASSETS: { fetch } } as never, {} as never) }
}

it('serves the page on every address', async () => {
  expect(await (await open('/dream/1').answer).text()).toBe('/')
})

it('never answers a missing script with the page', async () => {
  const { fetch, answer } = open('/assets/gone-12345678.js')
  const { status, headers } = await answer
  expect([status, headers.get('Cache-Control')]).toEqual([404, 'no-store'])
  expect(fetch).not.toHaveBeenCalled()
})
