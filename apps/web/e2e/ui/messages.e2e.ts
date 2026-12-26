import type { Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { picture, silence } from '../google-api'
import type { Member } from '../member'
import { expectAccessible, expectNoHorizontalOverflow, expectTouchTargets, pressEnterWhileComposing } from '../page-checks'
import { today } from './steps'

// The page asks every five seconds, because the test server offers no live connection.
const arrival = { timeout: 20_000 }

const thread = (page: Page) => page.getByRole('region', { name: '對話內容' })
const message = (page: Page, text: string) => thread(page).getByRole('listitem').filter({ hasText: text })
const input = (page: Page) => page.getByRole('textbox', { name: '訊息' })

async function befriend(one: Member, other: Member) {
  await one.gateway.social.follow(other.name)
  await other.gateway.social.follow(one.name)
}

async function write(page: Page, text: string) {
  await input(page).fill(text)
  await page.getByRole('button', { name: '傳送' }).click()
}

test('friends write to each other, see what was read and unsend', async ({
  signedInPage: page,
  member,
  newMember,
  openAs,
  isMobile,
}) => {
  const friend = await newMember()
  await befriend(member, friend)
  await page.goto(`/messages/${friend.name}`)
  await write(page, '晚安')
  await expect(message(page, '晚安')).toBeVisible()

  const other = await openAs(friend)
  const entry = other.getByRole('navigation', { name: '主選單' }).getByRole('link', { name: /^訊息/ })
  await expect(entry).toContainText('1', arrival)
  await entry.click()
  await other.getByRole('list', { name: '對話' }).getByRole('link', { name: new RegExp(member.name) }).click()
  await expect(message(other, '晚安')).toBeVisible()
  await expect(entry).not.toContainText('1', arrival)
  await expect(message(page, '晚安')).toContainText('已讀', arrival)

  await write(other, '你也是')
  await expect(message(page, '你也是')).toBeVisible(arrival)
  await expectNoHorizontalOverflow(page)
  if (isMobile) await expectTouchTargets(page)
  await expectAccessible(page)

  await message(page, '晚安').getByRole('button', { name: '訊息選項' }).click()
  await page.getByRole('button', { name: '收回' }).click()
  await page.getByRole('dialog', { name: '收回訊息' }).getByRole('button', { name: '收回' }).click()
  await expect(message(page, '晚安')).toHaveCount(0)
  await expect(message(other, '晚安')).toHaveCount(0, arrival)
})

test('a stranger sends one text, which can be accepted', async ({ signedInPage: page, member, newMember }) => {
  const stranger = await newMember()
  await stranger.gateway.messages.send({ handle: member.name, clientId: 'first', text: '認識一下' })
  await page.goto('/messages')
  await page.getByRole('button', { name: /^訊息請求/ }).click()
  await page.getByRole('link', { name: /認識一下/ }).click()
  const request = page.getByRole('group', { name: '訊息請求' })
  await expect(request).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await request.getByRole('button', { name: '接受' }).click()
  await expect(request).toBeHidden()
  await write(page, '你好')
  await expect(message(page, '你好')).toBeVisible()
  expect(await stranger.gateway.messages.open(member.name)).toMatchObject({ state: 'open' })
})

test('sends a picture and a sound from the own Drive', async ({ signedInPage: page, member, newMember, openAs }) => {
  const friend = await newMember()
  await befriend(member, friend)
  const shared: string[] = []
  page.on('request', (sent) => {
    if (sent.url().includes('/permissions')) shared.push(sent.postData() ?? '')
  })
  await page.goto(`/messages/${friend.name}`)
  const files = [
    { name: 'moon.png', mimeType: 'image/png', buffer: Buffer.from(picture, 'base64') },
    { name: 'sea.wav', mimeType: 'audio/wav', buffer: silence() },
  ]
  for (const file of files) {
    await page.getByLabel('選擇檔案').setInputFiles(file)
    await expect(page.getByRole('button', { name: '移除檔案' })).toBeVisible()
    await page.getByRole('button', { name: '傳送' }).click()
    await expect(page.getByRole('button', { name: '移除檔案' })).toBeHidden()
  }
  await expect.poll(async () => (await friend.gateway.messages.list(member.name)).items.length).toBe(2)
  expect(shared).toHaveLength(2)

  const other = await openAs(friend)
  await other.goto(`/messages/${member.name}`)
  await other.getByRole('button', { name: /^放大圖片/ }).click()
  await expect(other.getByRole('dialog', { name: '圖片' }).getByRole('img')).toBeVisible()
  await other.getByRole('button', { name: '關閉' }).click()
  await other.getByRole('button', { name: '播放sea.wav' }).click()
  await expect(other.getByRole('slider', { name: 'sea.wav的播放位置' })).toBeEnabled()
})

test('keeps its place while older messages load', async ({ signedInPage: page, member, newMember }) => {
  const friend = await newMember()
  await befriend(member, friend)
  for (let index = 1; index <= 45; index++) {
    await friend.gateway.messages.send({ handle: member.name, clientId: `old-${index}`, text: `第 ${index} 則` })
  }
  await page.goto(`/messages/${friend.name}`)
  await expect(thread(page).getByText('第 45 則')).toBeInViewport()
  await expect(async () => {
    await thread(page).evaluate((box) => box.scrollTo(0, -box.scrollHeight))
    await expect(thread(page).getByText('第 1 則', { exact: true })).toBeInViewport({ timeout: 500 })
  }).toPass()
  await page.getByRole('button', { name: '對話選項' }).click()
  await page.getByRole('button', { name: '刪除對話' }).click()
  await page.getByRole('button', { name: '刪除', exact: true }).click()
  await expect(page).toHaveURL(/\/messages$/)
  await expect(page.getByText('還沒有對話')).toBeVisible()
})

test('Enter sends a message, but not while composing', { tag: '@desktop' }, async ({ signedInPage: page, member, newMember, phrase }) => {
  const friend = await newMember()
  await befriend(member, friend)
  const { id } = await friend.gateway.dreams.create({ date: today, title: phrase, description: '海', visibility: 'public' })
  await page.goto(`/messages/${friend.name}`)
  await pressEnterWhileComposing(input(page), '晚安')
  await expect(input(page)).toHaveValue('晚安')
  await input(page).press('Enter')
  await expect(message(page, '晚安')).toBeVisible()
  await input(page).fill(new URL(`/dream/${id}`, page.url()).href)
  await input(page).press('Enter')
  await message(page, phrase).getByRole('link').click()
  await expect(page.getByRole('heading', { name: phrase })).toBeVisible()
})

test('sends a photo that can be seen once', async ({ signedInPage: page, member, newMember, openAs }) => {
  const friend = await newMember()
  await befriend(member, friend)
  await page.goto(`/messages/${friend.name}`)
  await page
    .getByLabel('選擇檔案')
    .setInputFiles({ name: 'moon.png', mimeType: 'image/png', buffer: Buffer.from(picture, 'base64') })
  await page.getByRole('switch', { name: '只能看一次' }).check()
  await expectNoHorizontalOverflow(page)
  await expectAccessible(page)
  await page.getByRole('button', { name: '傳送' }).click()
  await expect(message(page, '對方還沒打開')).toBeVisible()
  await expect(thread(page).getByRole('img')).toHaveCount(0)

  const other = await openAs(friend)
  await other.goto('/messages')
  await other.getByRole('list', { name: '對話' }).getByRole('link', { name: /只能看一次的照片/ }).click()
  await thread(other).getByRole('button', { name: /^只能看一次的照片/ }).click()
  const viewer = other.getByRole('dialog', { name: '只能看一次的照片' })
  await expect(viewer.getByRole('button', { name: '打開照片' })).toBeVisible()
  await expectAccessible(other)
  const loaded = other.waitForResponse((response) => response.url().includes('/api/media/'))
  await viewer.getByRole('button', { name: '打開照片' }).click()
  const media = await loaded
  expect(media.headers()['cache-control']).toBe('no-store')
  await expect(viewer.getByRole('img', { name: '只能看一次的照片' })).toBeVisible()
  await other.keyboard.press('Escape')
  await expect(viewer).toBeHidden()
  await expect(message(other, '你看過了')).toBeVisible()
  await expect(message(page, '對方看過了')).toBeVisible(arrival)

  const path = new URL(media.url()).pathname.replace('/api/', '')
  expect((await member.get(path)).status()).toBe(404)
  await other.reload()
  await expect(thread(other).getByRole('button', { name: /你看過了/ })).toHaveAttribute('aria-disabled', 'true')
})
