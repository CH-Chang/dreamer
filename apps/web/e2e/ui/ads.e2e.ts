import { expect, test } from '../fixtures'
import { expectAccessible, expectNoHorizontalOverflow, expectTouchTargets } from '../page-checks'
import { today } from './steps'

const contact = /^mailto:/

test('shows one labelled ad among the dreams, and none on the page of a person', async ({ page, member, phrase, isMobile }) => {
  for (let index = 0; index < 9; index++) {
    await member.gateway.dreams.create({ date: today, title: `${phrase} ${index}`, description: '海底的月亮', visibility: 'public' })
  }

  await page.goto('/explore')
  const tile = page.getByRole('link', { name: /^廣告\s*廣告招募中/ })
  await expect(tile).toHaveAttribute('href', contact)
  await tile.scrollIntoViewIfNeeded()
  await expect(tile).toBeVisible()
  // Words of a tile that is still rising are too faint to read.
  await expect
    .poll(() => page.locator('.tile[data-up]').evaluateAll((tiles) => tiles.every((tile) => getComputedStyle(tile).opacity === '1')))
    .toBe(true)
  await expectAccessible(page)
  await expectNoHorizontalOverflow(page)

  await page.goto('/feed')
  const ad = page.getByRole('region', { name: '廣告：廣告招募中' })
  await expect(ad).toBeAttached()
  for (let step = 0; step < 3; step++) {
    const address = page.url()
    await page.keyboard.press('ArrowDown')
    if (step < 2) await expect(page).not.toHaveURL(address)
  }
  await expect(ad).toBeInViewport({ ratio: 0.9 })
  await expect(ad.getByRole('link', { name: '洽談合作' })).toHaveAttribute('href', contact)
  if (isMobile) await expectTouchTargets(page)
  await expectNoHorizontalOverflow(page)
  await expectAccessible(page)

  await page.goto(`/feed?author=${member.name}`)
  await expect(page.getByRole('region', { name: `${phrase} 8` })).toBeVisible()
  await expect(ad).toHaveCount(0)
})
