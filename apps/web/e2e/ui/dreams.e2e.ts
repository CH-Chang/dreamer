import { expect, test } from '../fixtures'
import { dayDreams, deleteWithConfirm, openToday, todayCell, writeDream } from './steps'

test('writes, edits, tags and deletes a dream', async ({ signedInPage: page, member, phrase }) => {
  await member.gateway.categories.create({ name: '海洋' })
  await openToday(page)
  await writeDream(page, phrase)
  await expect(dayDreams(page)).toHaveCount(1)
  await page.reload()
  await expect(todayCell(page)).toHaveAccessibleName(/1 個夢境/)
  await todayCell(page).click()
  await dayDreams(page).getByRole('link').click()

  await page.getByRole('button', { name: '編輯', exact: true }).click()
  await page.getByRole('textbox', { name: '標題' }).fill('鯨的歌')
  await page.getByRole('combobox', { name: '標籤' }).fill('海')
  await page.getByRole('option', { name: '海洋' }).click()
  await page.getByRole('button', { name: '儲存' }).click()
  await expect(page.getByRole('heading', { name: '鯨的歌' })).toBeVisible()
  await expect(page.getByText('海洋')).toBeVisible()

  await page.getByRole('button', { name: '編輯紀錄' }).click()
  await expect(page.getByRole('list', { name: '編輯紀錄' })).toContainText('鯨的歌')

  await deleteWithConfirm(page, '刪除夢境')
  await expect(page).toHaveURL(/\/calendar$/)
  expect(await member.gateway.dreams.listAll()).toEqual([])
})

test('keeps the text when saving fails', async ({ signedInPage: page, guard, phrase }) => {
  guard.allow(/500/)
  const createPath = '**/api/dreams/create'
  await page.route(createPath, (route) => route.fulfill({ status: 500, json: { message: '系統發生錯誤，請稍後再試' } }))
  await openToday(page)
  await writeDream(page, phrase)
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('textbox', { name: '夢境內容' })).toHaveValue(phrase)

  await page.unroute(createPath)
  await page.getByRole('button', { name: '發布' }).click()
  await expect(dayDreams(page)).toContainText(phrase)
})

test('keeps two dreams on one day apart', async ({ signedInPage: page, phrase }) => {
  await openToday(page)
  await writeDream(page, `${phrase} 夜裡`)
  await page.getByRole('button', { name: '再記一個夢' }).click()
  await expect(page.getByRole('textbox', { name: '夢境內容' })).toHaveValue('')
  await writeDream(page, `${phrase} 午睡`)
  await expect(dayDreams(page)).toContainText([`${phrase} 夜裡`, `${phrase} 午睡`])
  await expect(todayCell(page)).toHaveAccessibleName(/2 個夢境/)

  await dayDreams(page).nth(1).getByRole('link').click()
  await page.getByRole('button', { name: '編輯', exact: true }).click()
  await page.getByRole('textbox', { name: '標題' }).fill('午睡的夢')
  await page.getByRole('button', { name: '儲存' }).click()
  await expect(page.getByRole('heading', { name: '午睡的夢' })).toBeVisible()

  await openToday(page)
  await dayDreams(page).first().getByRole('link').click()
  await deleteWithConfirm(page, '刪除夢境')
  await openToday(page)
  await expect(dayDreams(page)).toHaveCount(1)
  await expect(dayDreams(page)).toContainText('午睡的夢')
})
