import type { Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { expectAccessible } from '../page-checks'
import { today } from './steps'

test('keeps the chosen theme on every page', { tag: '@desktop' }, async ({ signedInPage: page, guard }) => {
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
  await expect(root).toHaveAttribute('data-theme', 'light')
  await page.goto('/settings')
  await expect(root).toHaveAttribute('data-theme', 'light')
  await page.getByRole('radio', { name: '跟隨系統' }).check()
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(root).toHaveAttribute('data-theme', 'light')
  await expect(page.locator('canvas[data-ready]')).toBeVisible({ timeout: 15_000 })
})

async function expectReadable(page: Page, paths: string[]) {
  for (const path of paths) {
    await test.step(path, async () => {
      await page.goto(path, { waitUntil: 'networkidle' })
      await expectAccessible(page)
    })
  }
}

test('reads well on the pages of dreams in both themes', { tag: '@desktop' }, async ({ signedInPage: page, member, phrase }) => {
  const { id } = await member.gateway.dreams.create({ date: today, title: phrase, description: '海', visibility: 'public' })
  await expectReadable(page, ['/calendar', '/explore', `/feed?author=${member.name}`, `/dream/${id}`, '/me'])
})

test('reads well on the pages with forms in both themes', { tag: '@desktop' }, async ({ signedInPage: page }) => {
  await expectReadable(page, ['/me/edit', '/messages/dream-friends', '/categories', '/settings', '/privacy'])
})
