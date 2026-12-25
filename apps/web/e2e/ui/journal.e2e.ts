import { expect, test } from '../fixtures'
import { dayDreams, openToday, publishStep, today } from './steps'

const spoken = '有一片很黑的水'

function fakeSpeech(transcript: string) {
  const result = Object.assign([{ transcript }], { isFinal: true })
  function FakeRecognition() {
    const recognition = {
      onresult: (_event: object) => {},
      start: () => setTimeout(() => recognition.onresult({ resultIndex: 0, results: [result] })),
      stop: () => {},
    }
    return recognition
  }
  Object.assign(window, { SpeechRecognition: FakeRecognition })
}

test('speaks a dream, finds the draft again, then names and polishes it', { tag: '@desktop' }, async ({ signedInPage: page, phrase }) => {
  await page.addInitScript(fakeSpeech, spoken)
  await openToday(page)
  const text = page.getByRole('textbox', { name: '夢境內容' })
  await text.fill(phrase)
  await page.getByRole('button', { name: '開始語音輸入' }).click()
  await expect(text).toHaveValue(phrase + spoken)
  await page.getByRole('button', { name: '停止錄音' }).click()

  await openToday(page)
  await expect(text).toHaveValue(phrase + spoken)
  await page.getByRole('button', { name: '封進信裡' }).click()
  await publishStep(page).getByRole('button', { name: '發布' }).click()

  const titles = dayDreams(page).getByRole('group', { name: '快速選標題' })
  await expect(titles.getByRole('button')).toHaveText(['月下潮聲', '沉睡的燈塔', '鯨的歌'])
  await expect(titles.getByRole('button', { name: '月下潮聲' })).toHaveAttribute('aria-pressed', 'true')
  await titles.getByRole('button', { name: '鯨的歌' }).click()
  await expect(titles).toHaveCount(0)
  await dayDreams(page).getByRole('link').click()
  await expect(page.getByRole('heading', { name: '鯨的歌' })).toBeVisible()

  await page.getByRole('button', { name: '編輯', exact: true }).click()
  await page.getByRole('button', { name: '潤飾' }).click()
  await expect(text).toHaveValue('潤飾後的夢境')
  await page.evaluate(() => history.back())
  await page.getByRole('alertdialog', { name: '還沒儲存' }).getByRole('button', { name: '繼續編輯' }).click()
  await expect(text).toHaveValue('潤飾後的夢境')
  await page.getByRole('button', { name: '儲存' }).click()
  await page.getByRole('button', { name: '編輯紀錄' }).click()
  await expect(page.getByRole('list', { name: '編輯紀錄' })).toContainText('改為「潤飾後的夢境」')
})

test('leaves while a video is made, then saves and downloads it', { tag: '@desktop' }, async ({ signedInPage: page, member, phrase, vertex }) => {
  const { gateway } = member
  const { id } = await gateway.dreams.create({ date: today, description: phrase, visibility: 'private' })
  await page.goto(`/dream/${id}`)
  await page.getByRole('button', { name: '請 AI 命名' }).click()
  await page.getByRole('button', { name: '沉睡的燈塔' }).click()
  await expect(page.getByRole('heading', { name: '沉睡的燈塔' })).toBeVisible()

  await vertex('success', 'slow')
  await page.getByRole('button', { name: '生成', exact: true }).click()
  await page.getByRole('button', { name: '生成影片' }).click()
  await expect(page.getByText('影片製作中')).toBeVisible()
  await expect.poll(async () => (await gateway.artworks.list(id))[0].operation).toContain(phrase)
  await page.close()

  await vertex('success')
  const later = await page.context().newPage()
  await later.goto(`/dream/${id}`)
  await later.getByRole('button', { name: '授權並繼續' }).click()
  await expect(later.getByLabel('沉睡的燈塔的影片')).toBeVisible()
  const download = later.waitForEvent('download')
  await later.getByRole('button', { name: '下載' }).click()
  expect((await download).suggestedFilename()).toBe('沉睡的燈塔.webm')
})

test('tells on another page that a video is done', { tag: '@desktop' }, async ({ signedInPage: page, member: { gateway }, phrase, vertex }) => {
  const { id } = await gateway.dreams.create({ date: today, title: '燈塔', description: phrase, visibility: 'private' })
  await page.goto(`/dream/${id}`)
  await vertex('success', 'slow')
  await page.getByRole('button', { name: '生成', exact: true }).click()
  await page.getByRole('button', { name: '生成影片' }).click()
  await expect(page.getByText('影片製作中')).toBeVisible()
  await expect.poll(async () => (await gateway.artworks.list(id))[0].operation).toContain(phrase)
  await page.getByRole('link', { name: '返回日曆' }).click()
  await vertex('success')
  await expect(page.getByText('影片完成了')).toBeVisible({ timeout: 25_000 })
  await page.getByRole('link', { name: '去看看' }).click()
  await expect(page.getByLabel('燈塔的影片')).toBeVisible()
})

test('renames and deletes a category that a dream carries', { tag: '@desktop' }, async ({ signedInPage: page, member: { gateway }, phrase }) => {
  const { id } = await gateway.categories.create({ name: '海洋' })
  await gateway.dreams.create({ date: today, description: phrase, tags: [id], visibility: 'private' })
  await page.goto('/categories')
  const row = page.getByRole('main').getByRole('listitem')
  await expect(row).toContainText('1 個夢')

  await row.getByRole('button', { name: '編輯' }).click()
  await row.getByRole('textbox', { name: '新的名稱' }).fill('深海')
  await row.getByRole('button', { name: '珊瑚色', exact: true }).click()
  await row.getByRole('button', { name: '月亮' }).click()
  await row.getByRole('button', { name: '儲存' }).click()
  await expect(row).toContainText('深海')
  expect(await gateway.categories.list()).toMatchObject([{ name: '深海', color: '#f2917a', icon: 'moon' }])

  await row.getByRole('button', { name: '刪除' }).click()
  await page.getByRole('alertdialog', { name: '刪除類別' }).getByRole('button', { name: '刪除' }).click()
  await expect(row).toHaveCount(0)
  expect(await gateway.dreams.listAll()).toMatchObject([{ tags: [] }])
})
