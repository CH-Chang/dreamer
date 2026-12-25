import { expect, test } from '../fixtures'
import { pressEnterWhileComposing } from '../page-checks'
import { today } from './steps'

test('searches only after the composition ends', async ({ signedInPage: page }) => {
  const search = page.getByRole('searchbox', { name: '搜尋' })
  await pressEnterWhileComposing(search, '海洋')
  await expect(search).toHaveValue('海洋')
  await expect(page).toHaveURL(/\/calendar$/)
  await search.press('Enter')
  await expect(page).toHaveURL(/\/search\?q=/)
})

test('adds a category only after the composition ends', async ({ signedInPage: page, member }) => {
  await page.goto('/categories')
  const name = page.getByRole('textbox', { name: '類別名稱' })
  await pressEnterWhileComposing(name, '海洋')
  await expect(name).toHaveValue('海洋')
  expect(await member.gateway.categories.list()).toEqual([])
  await name.press('Enter')
  await expect(page.getByRole('listitem').filter({ hasText: '海洋' })).toBeVisible()
})

test('picks no tag while composing', async ({ signedInPage: page, member, phrase }) => {
  await member.gateway.categories.create({ name: '海洋' })
  const { id } = await member.gateway.dreams.create({ date: today, description: phrase, visibility: 'private' })
  await page.goto(`/dream/${id}`)
  await page.getByRole('button', { name: '編輯', exact: true }).click()
  const tags = page.getByRole('combobox', { name: '標籤' })
  await pressEnterWhileComposing(tags, '海')
  await expect(page.getByRole('button', { name: '移除標籤 海洋' })).toHaveCount(0)
  await tags.press('Enter')
  await expect(page.getByRole('button', { name: '移除標籤 海洋' })).toBeVisible()
})
