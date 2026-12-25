import { expect, test } from '../fixtures'

test('sends the policy with every page', async ({ request }) => {
  for (const path of ['/', '/calendar', '/favicon.svg']) {
    expect((await request.get(path)).headers()).toMatchObject({
      'content-security-policy': expect.stringContaining("default-src 'none'"),
      'x-content-type-options': 'nosniff',
      'permissions-policy': expect.stringContaining('microphone=(self)'),
      'cross-origin-opener-policy': 'same-origin-allow-popups',
    })
  }
  expect((await request.get('/api/health')).headers()['content-security-policy']).toBe("default-src 'none'; frame-ancestors 'none'")
})

test('loads fonts and the scene, and stops foreign scripts', async ({ signedInPage: page, guard }) => {
  await expect(page.locator('link[href*="fonts.googleapis.com/css2"]')).toHaveJSProperty('media', 'all')
  await expect(page.locator('canvas').first()).toBeAttached()
  expect(guard.take()).toEqual([])

  guard.allow(/Content Security Policy/)
  const violated = await page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const directives: string[] = []
        document.addEventListener('securitypolicyviolation', ({ effectiveDirective }) => {
          if (directives.push(effectiveDirective) === 2) resolve(directives)
        })
        const inline = document.createElement('script')
        inline.textContent = 'document.title = "changed"'
        document.head.append(inline)
        void fetch('https://example.com/').catch(() => undefined)
      }),
  )
  expect(violated.sort()).toEqual(['connect-src', 'script-src-elem'])
  await expect(page).not.toHaveTitle('changed')
})
