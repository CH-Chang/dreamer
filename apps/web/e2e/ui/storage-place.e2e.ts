import { expect, test } from '../fixtures'
import { newcomer, uniqueName } from '../names'
import { openRow } from './steps'
import { expectAccessible, expectNoHorizontalOverflow, expectTouchTargets } from '../page-checks'

test.use({ account: async ({}, provide) => provide({ name: uniqueName(newcomer) }) })

test('asks once where works go while a comic is drawn, and changes it in settings', async ({
  signedInPage: page,
  member,
  phrase,
  isMobile,
}) => {
  const uploads: string[] = []
  page.on('request', (sent) => {
    if (sent.url().includes('uploadType=resumable')) uploads.push(sent.postData() ?? '')
  })
  const { id } = await member.gateway.dreams.create({ date: '2026-01-10', description: phrase, visibility: 'private' })
  await page.goto(`/dream/${id}`)
  await page.getByRole('button', { name: '生成', exact: true }).click()
  await page.getByRole('button', { name: '生成漫畫' }).click()

  const step = page.getByRole('dialog', { name: '作品存在哪裡' })
  await expect(step).toBeVisible()
  await expectNoHorizontalOverflow(page)
  if (isMobile) await expectTouchTargets(page)
  await expectAccessible(page)
  await expect.poll(() => uploads.length).toBe(1)
  await step.getByRole('textbox', { name: '資料夾名稱' }).fill('夢的作品')
  await step.getByRole('radio', { name: '分開放' }).click()
  await step.getByRole('button', { name: '儲存' }).click()
  await expect(step).toBeHidden()

  await page.goto('/settings')
  await openRow(page, '儲存位置')
  const place = page.getByRole('dialog', { name: '儲存位置' })
  await place.getByRole('button', { name: '連接 Google Drive' }).click()
  await expect(place.getByText('夢的作品')).toBeVisible()
  await expect(page.getByRole('radio', { name: '分開放' })).toBeChecked()
  await expect(step).toBeHidden()

  await page.getByRole('button', { name: '更換資料夾' }).click()
  await page.getByRole('textbox', { name: '新資料夾的名稱' }).fill('新的地方')
  await page.getByRole('button', { name: '建立並使用' }).click()
  await expect(place.getByText('新的地方')).toBeVisible()
  await expect(page.getByRole('link', { name: '在雲端硬碟開啟' })).toHaveAttribute('href', /drive\.google\.com/)
})
