import { expect, test } from '../fixtures'
import { dayDreams, openPublishStep, publishStep, startDriveDiary, todayCell } from '../ui/steps'

test('a person using Google Drive films a dream with the chosen model', async ({ page, phrase }) => {
  const calls: string[] = []
  page.on('request', (sent) => {
    if (sent.url().includes('aiplatform')) calls.push(sent.url())
  })
  await page.goto('/')
  await startDriveDiary(page)
  await expect(todayCell(page)).toBeVisible()

  await page.getByRole('link', { name: '我的' }).click()
  await page.getByRole('link', { name: '設定' }).click()
  await page.getByRole('textbox', { name: 'GCP 專案 ID' }).fill('my-project')
  await page.getByRole('button', { name: '儲存', exact: true }).click()
  await page.getByRole('combobox', { name: '影片模型' }).click()
  await page.getByRole('option', { name: /Omni/ }).click()
  await page.getByRole('button', { name: '儲存模型' }).click()
  await expect(page.getByRole('button', { name: '儲存模型' })).toBeDisabled()

  await page.getByRole('link', { name: '日曆' }).click()
  await todayCell(page).click()
  await openPublishStep(page, phrase)
  await publishStep(page).getByRole('button', { name: '收進日記' }).click()
  await dayDreams(page).getByRole('link').click()
  await page.getByRole('button', { name: '生成', exact: true }).click()
  await page.getByRole('button', { name: '生成影片' }).click()
  await expect.poll(() => calls.some((url) => /\/interactions\/.+/.test(url)), { timeout: 30_000 }).toBe(true)
  await expect(page.locator('video')).toBeVisible()
})
