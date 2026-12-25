import { readFile } from 'node:fs/promises'
import { expect, test } from '../fixtures'
import { openPublishStep, openToday, publishStep, today } from './steps'

test('keeps the preferences and hands over the data', { tag: '@desktop' }, async ({ signedInPage: page, member, phrase }) => {
  await member.gateway.dreams.create({ date: '2026-01-10', description: phrase, visibility: 'public' })
  await page.goto('/settings')
  const isPrivate = page.getByRole('radio', { name: '私人' })
  await isPrivate.click()
  await expect(isPrivate).toBeChecked()
  const language = page.getByRole('combobox', { name: '偏好語言' })
  await language.click()
  await page.getByRole('option', { name: 'English' }).click()
  await expect(language).toContainText('English')
  await page.getByRole('button', { name: '檢查連線' }).click()
  await expect(page.getByText('伺服器連線正常')).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '下載我的資料' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe(`夢貘-${today}.json`)
  const data = await readFile(await file.path(), 'utf8')
  expect(data).toContain(phrase)
  expect(data).toContain('"language": "en-US"')

  await openToday(page)
  await openPublishStep(page, phrase)
  await expect(publishStep(page).getByRole('radio', { name: '私人' })).toBeChecked()
})
