import { expect, test } from '../fixtures'
import { readerEmail } from '../google-api'

test('answers health and public settings', async ({ request }) => {
  expect(await (await request.get('/api/health')).json()).toEqual({ ok: true })
  expect(await (await request.get('/api/config')).json()).toEqual({ googleClientId: 'e2e', mediaReader: readerEmail, viewOnce: true })
})

test('serves the built web on every page address', async ({ request }) => {
  for (const path of ['/', '/calendar', '/dream/any']) {
    expect(await (await request.get(path)).text()).toContain('<div id="root">')
  }
})
