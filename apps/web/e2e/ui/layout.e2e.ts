import { expect, test } from '../fixtures'
import { chooseFullMotion, expectCanvasMoves, expectCanvasStill, expectFormsFill, expectNoHorizontalOverflow, expectTouchTargets } from '../page-checks'
import { today } from './steps'

const screens = [
  { width: 360, height: 740 },
  { width: 768, height: 1024 },
  { width: 844, height: 390 },
]

test.describe('by touch', () => {
  test.use({ viewport: screens[0], isMobile: true, hasTouch: true })

  test('fits phones, tablets and landscape', { tag: '@desktop' }, async ({ signedInPage: page, member, newMember, phrase }) => {
    const author = await newMember()
    await member.gateway.social.follow(author.name)
    await author.gateway.social.follow(member.name)
    const { id } = await member.gateway.dreams.create({ date: today, title: phrase, description: '海', visibility: 'public' })
    for (const path of [
      '/calendar',
      '/explore',
      `/feed?author=${member.name}`,
      `/dream/${id}`,
      '/me',
      '/me/edit',
      '/me/friends',
      '/messages',
      `/messages/${author.name}`,
      '/messages/dream-friends',
      `/@${author.name}`,
      `/@${author.name}/followers`,
      '/settings',
      '/categories',
      '/search',
      '/privacy',
    ]) {
      await page.goto(path, { waitUntil: 'networkidle' })
      await expect(page.getByRole('main').getByRole('heading').first()).toBeAttached()
      for (const screen of screens) {
        await test.step(`${path} ${screen.width}x${screen.height}`, async () => {
          await page.setViewportSize(screen)
          await expectNoHorizontalOverflow(page)
          await expectTouchTargets(page)
          if (screen.width < 768) await expectFormsFill(page)
        })
      }
    }
  })
})

test.describe('on a small window', () => {
  test.use({ viewport: { width: 800, height: 600 } })

  test('holds the scene still for reduced motion only', { tag: '@desktop' }, async ({ page }) => {
    await chooseFullMotion(page)
    await page.goto('/')
    await expect(page.locator('.plate-sheet[data-ready] > canvas').first()).toBeVisible({ timeout: 15_000 })
    await expectCanvasStill(page)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expectCanvasMoves(page)
  })

  test('holds the scene still where the CPU draws', { tag: '@desktop' }, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-still')
    await expect(page.locator('.plate-sheet[data-ready]')).toBeVisible({ timeout: 15_000 })
    await expectCanvasStill(page)
  })
})

test('opens the legal pages from the landing page and comes back', { tag: '@desktop' }, async ({ page }) => {
  await page.goto('/')
  for (const name of ['隱私權聲明', '服務條款']) {
    await page.getByRole('navigation', { name: '說明' }).getByRole('link', { name }).click()
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
    await expect(page.locator('a[href^="mailto:"]').first()).toBeVisible()
    await page.getByRole('button', { name: '回上一頁' }).click()
    await expect(page).toHaveURL(/\/$/)
  }
})
