import type { Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { geminiKey } from '../google-api'
import { expectAccessible, expectNoHorizontalOverflow, expectTouchTargets } from '../page-checks'
import { connectDrive, dayDreams, openPublishStep, openRow, publishStep, startDriveDiary, todayCell } from '../ui/steps'

function recordCalls(page: Page, host: string) {
  const calls: string[] = []
  page.on('request', (sent) => {
    if (sent.url().includes(host)) calls.push(sent.url())
  })
  return calls
}

async function testKey(page: Page, key: string) {
  await page.getByRole('textbox', { name: 'Gemini API 金鑰' }).fill(key)
  await page.getByRole('button', { name: '測試金鑰' }).click()
}

async function writeAndOpen(page: Page, phrase: string) {
  await page.getByRole('link', { name: '日曆' }).click()
  await todayCell(page).click()
  await openPublishStep(page, phrase)
  await publishStep(page).getByRole('button', { name: '收進日記' }).click()
  await dayDreams(page).getByRole('link').click()
}

async function film(page: Page) {
  await page.getByRole('button', { name: '生成影片' }).click()
  await expect(page.locator('video')).toBeVisible({ timeout: 30_000 })
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true })

  test('walks through the key and films without a project', async ({ page, guard, phrase }) => {
    guard.allow(/400/)
    const calls = recordCalls(page, 'generativelanguage')
    const projectCalls = recordCalls(page, 'aiplatform')
    await page.goto('/')
    await connectDrive(page)
    await expectNoHorizontalOverflow(page)
    await expectAccessible(page)
    await page.getByRole('button', { name: /Gemini API 金鑰/ }).click()
    await expectNoHorizontalOverflow(page)
    await expectTouchTargets(page)
    await expectAccessible(page)

    await testKey(page, `${geminiKey}-wrong`)
    await expect(page.getByRole('alert')).toContainText('不認得這把金鑰')
    await testKey(page, geminiKey)
    await expect(page.getByText('可以使用')).toBeVisible()
    await page.getByRole('button', { name: '前往日曆' }).click()

    await writeAndOpen(page, phrase)
    await page.getByRole('button', { name: '生成', exact: true }).click()
    await film(page)
    expect(calls.some((url) => /\/v1beta\/interactions\/.+/.test(url))).toBe(true)
    expect(calls.join()).not.toContain(geminiKey)
    expect(projectCalls).toEqual([])
  })
})

test('opens the guide in place when a skipped setup is needed, and removes the key on signing out', async ({
  page,
  phrase,
}) => {
  await page.goto('/')
  await startDriveDiary(page)
  await writeAndOpen(page, phrase)
  await page.getByRole('button', { name: '生成', exact: true }).click()
  await page.getByRole('button', { name: '生成漫畫' }).click()
  const guide = page.getByRole('dialog', { name: 'AI 設定' })
  await guide.getByRole('button', { name: /Gemini API 金鑰/ }).click()
  await testKey(page, geminiKey)
  await guide.getByRole('button', { name: '完成' }).click()
  await expect(guide).toBeHidden()
  await expect(page.getByRole('button', { name: '生成漫畫' })).toBeVisible()
  await page.getByRole('button', { name: '關閉' }).click()

  await page.getByRole('link', { name: '我的' }).click()
  await page.getByRole('button', { name: '登出' }).click()
  await page.getByRole('button', { name: '連接 Google Drive' }).click()
  await expect(page.getByRole('heading', { name: 'AI 設定' })).toBeVisible()
})

test('films a dream with the chosen model of the own project', async ({ page, phrase }) => {
  const calls = recordCalls(page, 'aiplatform')
  await page.goto('/')
  await connectDrive(page)
  await page.getByRole('button', { name: /我的 GCP 專案/ }).click()
  await page.getByRole('textbox', { name: 'GCP 專案 ID' }).fill('my-project')
  await page.getByRole('button', { name: '測試專案' }).click()
  await page.getByRole('button', { name: '前往日曆' }).click()

  await page.getByRole('link', { name: '我的' }).click()
  await page.getByRole('link', { name: '設定' }).click()
  await openRow(page, 'AI 模型')
  await page.getByRole('combobox', { name: '影片模型' }).click()
  await page.getByRole('option', { name: /Omni/ }).click()
  await page.getByRole('button', { name: '儲存模型' }).click()
  await expect(page.getByRole('button', { name: '儲存模型' })).toBeDisabled()
  await page.getByRole('button', { name: '關閉' }).click()

  await writeAndOpen(page, phrase)
  await page.getByRole('button', { name: '生成', exact: true }).click()
  await film(page)
  expect(calls.some((url) => /\/interactions\/.+/.test(url))).toBe(true)
})
