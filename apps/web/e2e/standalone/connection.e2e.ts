import type { Page } from '@playwright/test'
import { expect, signIn, test } from '../fixtures'
import { driveToken } from '../google-api'
import { expectAccessible, expectNoHorizontalOverflow, expectTouchTargets } from '../page-checks'
import { origin as server } from '../sites'
import { consent, dayDreams, openPublishStep, openRow, publishStep, startDriveDiary, todayCell } from '../ui/steps'

const setup = (page: Page) => page.getByRole('heading', { name: '夢要收在哪裡' })

async function chooseServer(page: Page, address: string) {
  await page.getByRole('textbox', { name: '伺服器網址' }).fill(address)
  await page.getByRole('button', { name: '測試並繼續' }).click()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(setup(page)).toBeVisible()
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true })

  test('offers the choice within reach', async ({ page }) => {
    await expectNoHorizontalOverflow(page)
    await expectTouchTargets(page)
    await expectAccessible(page)
  })
})

test('connects to a server on another origin, keeps the session and changes back', async ({ page, guard }) => {
  guard.allow(/409/)
  await chooseServer(page, 'http://dreams.example.com')
  await expect(page.getByRole('alert')).toContainText('https')

  await chooseServer(page, server)
  await signIn(page)
  const terms = page.getByRole('dialog', { name: '個人資料保護聲明與隱私權條款' })
  await expect(terms.getByText('這個 ID 可以使用')).toBeVisible()
  await consent(page).check()
  await terms.getByRole('button', { name: '同意條款並完成註冊' }).click()
  await expect(page).toHaveURL(/\/calendar$/)
  await page.reload()
  await expect(todayCell(page)).toBeVisible()

  await page.goto('/settings')
  await openRow(page, '連線方式')
  await page.getByRole('button', { name: '登出並更換連線方式' }).click()
  await expect(setup(page)).toBeVisible()
  await expect(page.getByRole('textbox', { name: '伺服器網址' })).toHaveValue(server)
})

test('writes a dream to Google Drive without a server', async ({ page, account, phrase, request }) => {
  const calls: string[] = []
  page.on('request', (sent) => {
    if (new URL(sent.url()).pathname.startsWith('/api/')) calls.push(sent.url())
  })
  await startDriveDiary(page)
  const tabs = page.getByRole('navigation', { name: '主選單' }).getByRole('link')
  await expect(tabs.filter({ hasText: /./ })).toHaveText(['日曆', '搜尋', '我的'])

  await todayCell(page).click()
  await openPublishStep(page, phrase)
  await expect(publishStep(page).getByText('只有你看得到')).toBeVisible()
  await expect(publishStep(page).getByRole('radio', { name: '公開' })).toHaveCount(0)
  await publishStep(page).getByRole('button', { name: '收進日記' }).click()
  await expect(dayDreams(page)).toContainText(phrase)

  await page.reload()
  await page.getByRole('button', { name: '連接 Google Drive' }).click()
  await expect(page).toHaveURL(/\/calendar$/)
  await todayCell(page).click()
  await expect(dayDreams(page)).toHaveCount(1)
  await dayDreams(page).getByRole('link').click()
  await expect(page.getByRole('heading', { name: '留言' })).toHaveCount(0)
  await page.getByRole('button', { name: '編輯', exact: true }).click()
  await page.getByRole('textbox', { name: '標題' }).fill('鯨的歌')
  await page.getByRole('button', { name: '儲存' }).click()
  await expect(page.getByRole('heading', { name: '鯨的歌' })).toBeVisible()

  expect(calls).toEqual([])
  const files = await request.get('/e2e/google', {
    params: { url: "https://www.googleapis.com/drive/v3/files?q=appProperties has { key='dreamer' and value='diary' }" },
    headers: { Authorization: `Bearer ${driveToken(account.name)}` },
  })
  expect((await files.json()).files).toHaveLength(1)
})

test('offers a way back after the access is revoked', async ({ page, guard, account }) => {
  guard.allow(/401/)
  await startDriveDiary(page)

  // Without a recent click there is no silent renewal, so the page has to ask.
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { isActive: false } }),
  )
  const google = /(sheets|www)\.googleapis\.com/
  await page.route(google, (route) =>
    route.fulfill({ status: 401, json: {}, headers: { 'Access-Control-Allow-Origin': '*' } }),
  )
  await todayCell(page).click()
  await openPublishStep(page, `${account.name} 的夢`)
  await publishStep(page).getByRole('button', { name: '收進日記' }).click()
  await expect(page.getByText('Google Drive 的授權已過期或被撤銷')).toBeVisible()

  await page.unroute(google)
  await page.getByRole('button', { name: '重新連接' }).click()
  await publishStep(page).getByRole('button', { name: '收進日記' }).click()
  await expect(dayDreams(page)).toHaveCount(1)
})
