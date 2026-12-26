import { expect, test } from '../fixtures'
import { expectAccessible } from '../page-checks'
import { today } from './steps'

test('keeps the chosen theme, and the feed dark', { tag: '@desktop' }, async ({ signedInPage: page, guard }) => {
  guard.allow(/ERR_FAILED/)
  const root = page.locator('html')
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await page.goto('/settings')
  await page.getByRole('radio', { name: '淺色' }).check()
  await expect(root).toHaveAttribute('data-theme', 'light')

  await page.route('**/assets/*.js', (route) => route.abort())
  await page.goto('/calendar', { waitUntil: 'commit' })
  await expect(root).toHaveAttribute('data-theme', 'light')
  await expect(root).toHaveCSS('background-color', 'rgb(245, 238, 224)')
  await page.unroute('**/assets/*.js')

  await page.goto('/feed')
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await page.goto('/settings')
  await expect(root).toHaveAttribute('data-theme', 'light')
  await page.getByRole('radio', { name: '跟隨系統' }).check()
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(root).toHaveAttribute('data-theme', 'light')
  await expect(page.locator('canvas[data-ready]')).toBeVisible({ timeout: 15_000 })
})

test('reads well on the main pages in both themes', { tag: '@desktop' }, async ({ signedInPage: page, member, phrase }) => {
  const { id } = await member.gateway.dreams.create({ date: today, title: phrase, description: '海', visibility: 'public' })
  for (const path of ['/calendar', '/explore', `/dream/${id}`, '/me', '/settings', '/privacy']) {
    await test.step(path, async () => {
      await page.goto(path, { waitUntil: 'networkidle' })
      await expectAccessible(page)
    })
  }
})
