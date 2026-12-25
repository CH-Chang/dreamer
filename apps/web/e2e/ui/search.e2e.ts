import { expect, test } from '../fixtures'

test('searches by text, tag and dates', async ({ signedInPage: page, member: { gateway } }) => {
  const sea = await gateway.categories.create({ name: '海洋' })
  for (const [date, title, tags] of [
    ['2026-01-10', '鯨的歌', [sea.id]],
    ['2026-02-10', '飛過屋頂', [sea.id]],
    ['2026-03-10', '鯨與燈塔', []],
  ] as const) {
    await gateway.dreams.create({ date, title, description: '夢', tags: [...tags], visibility: 'private' })
  }

  for (const [query, titles] of [
    ['鯨', ['鯨與燈塔', '鯨的歌']],
    ['#海洋', ['飛過屋頂', '鯨的歌']],
    ['#海洋 鯨', ['鯨的歌']],
    ['since:2026-02 to:2026-02', ['飛過屋頂']],
  ] as const) {
    await page.goto('/calendar')
    const search = page.getByRole('searchbox', { name: '搜尋' })
    await search.fill(query)
    await search.press('Enter')
    const results = page.getByRole('main').getByRole('link').filter({ hasText: /鯨|飛/ })
    await expect(results, query).toHaveCount(titles.length)
    for (const title of titles) await expect(results.filter({ hasText: title }), query).toHaveCount(1)
  }
})
