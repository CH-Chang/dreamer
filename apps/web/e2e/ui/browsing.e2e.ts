import type { APIRequestContext, Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { uploadToDrive } from '../google'
import type { Member } from '../member'
import { today } from './steps'

test.use({ contextOptions: { reducedMotion: 'no-preference' } })

async function publishVideos(request: APIRequestContext, { name, gateway }: Member, titles: string[]) {
  for (const title of titles) {
    const { id: dreamId } = await gateway.dreams.create({ date: today, title, description: '海', visibility: 'public' })
    const { id } = await gateway.artworks.begin({ dreamId, kind: 'video', mode: 'system', withCharacter: false })
    await gateway.artworks.finish(id, `drive://${await uploadToDrive(request, name, { mimeType: 'video/webm' })}`)
  }
}

const playing = (page: Page) =>
  page.locator('video').evaluateAll((videos) =>
    videos.filter((video) => !(video as HTMLVideoElement).paused).map((video) => video.getAttribute('aria-label')),
  )

test('moves one dream at a time and plays only the current video', async ({ page, request, member, isMobile, phrase }) => {
  const [first, second, third] = ['甲', '乙', '丙'].map((name) => `${phrase} ${name}`)
  await publishVideos(request, member, [third, second, first])
  await page.goto(`/feed?author=${member.name}`)
  const shows = async (title: string) => {
    await expect(page.getByRole('region', { name: title })).toBeInViewport({ ratio: 0.9 })
    await expect.poll(() => playing(page)).toEqual([`${title}的影片`])
  }

  await shows(first)
  await page.keyboard.press('ArrowDown')
  await shows(second)
  // Mobile emulation has no wheel.
  if (isMobile) await page.keyboard.press('ArrowDown')
  else {
    await page.getByRole('region', { name: second }).hover()
    await page.mouse.wheel(0, 400)
  }
  await shows(third)
  await page.keyboard.press('ArrowUp')
  await shows(second)
})

test('explores anonymously and comes back to the same place', async ({ page, request, member, phrase }) => {
  const videos = [`${phrase} 影片一`, `${phrase} 影片二`]
  await publishVideos(request, member, videos)
  for (let index = 0; index < 24; index++) {
    await member.gateway.dreams.create({ date: today, title: `${phrase} ${index}`, description: '海', visibility: 'public' })
  }
  await member.gateway.dreams.create({ date: today, title: `${phrase} 秘密`, description: '海', visibility: 'private' })

  await page.goto('/explore')
  // Other tests publish here too.
  const tiles = page.getByRole('list', { name: '公開的夢' }).getByRole('link', { name: phrase })
  await page.getByRole('button', { name: '影片' }).click()
  await expect(tiles).toHaveCount(2)
  await page.getByRole('button', { name: '文字' }).click()
  await expect(tiles.filter({ hasText: `${phrase} 23` })).toBeVisible()
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(tiles).toHaveCount(24, { timeout: 500 })
  }).toPass()
  await expect(page.getByText('秘密')).toHaveCount(0)

  const chosen = page.getByRole('link', { name: `${phrase} 9` })
  // The click scrolls to its target first, so the place is read as it lands.
  await page.evaluate(() =>
    addEventListener('click', () => (document.body.dataset.leftAt = String(window.scrollY)), { capture: true, once: true }),
  )
  await chosen.click()
  await expect(page.getByRole('region', { name: `${phrase} 9` })).toBeInViewport({ ratio: 0.9 })
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('region', { name: `${phrase} 9` })).not.toBeInViewport()
  await page.getByRole('button', { name: '離開' }).click()
  await expect(chosen).toBeFocused()
  await expect(page.getByRole('button', { name: '文字' })).toHaveAttribute('aria-pressed', 'true')
  const moved = await page.evaluate(() => window.scrollY - Number(document.body.dataset.leftAt))
  expect(Math.abs(moved)).toBeLessThanOrEqual(2)
})
