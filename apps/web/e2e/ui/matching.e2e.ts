import type { MatchProfileInput, Region } from '@dreamer/core'
import type { Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import type { Member } from '../member'
import { expectAccessible, expectNoHorizontalOverflow, expectTouchTargets } from '../page-checks'
import { openRow, today } from './steps'

// The page asks every five seconds, because the test server offers no live connection.
const arrival = { timeout: 20_000 }

const dreams = ['我在海邊飛行，月亮很大', '一隻貓在森林裡追逐我', '列車開進海裡，魚在窗外']

async function dreamAlike(member: Member) {
  for (const description of dreams) {
    await member.gateway.dreams.create({ date: today, title: '', description, visibility: 'public' })
  }
}

// Each test meets its people in a region of its own.
const detailsIn = (region: Region): MatchProfileInput => ({
  gender: 'private',
  birthYear: Number(today.slice(0, 4)) - 30,
  region,
  friends: [],
  romance: null,
  wantedRegions: [region],
  minAge: 18,
  maxAge: null,
})

const thread = (page: Page) => page.getByRole('region', { name: '對話內容' })
const input = (page: Page) => page.getByRole('textbox', { name: '訊息' })

async function meet(one: Member, other: Member) {
  const {
    suggestions: [found],
  } = await one.gateway.matching.today()
  await one.gateway.matching.invite(found.code)
  const {
    invitations: [invitation],
  } = await other.gateway.matching.today()
  await other.gateway.matching.accept(invitation.code)
  return found.code
}

async function talk(code: string, one: Member, other: Member, exchanges: number) {
  for (let turn = 0; turn < exchanges; turn++) {
    for (const member of [one, other]) {
      await member.gateway.matching.send({ code, clientId: crypto.randomUUID(), text: `第 ${turn + 1} 句` })
    }
  }
}

test('joins, meets someone alike and talks without knowing who it is', async ({
  signedInPage: page,
  member,
  newMember,
  openAs,
  isMobile,
}) => {
  const region: Region = isMobile ? 'penghu' : 'kinmen'
  const stranger = await newMember()
  await dreamAlike(member)
  await dreamAlike(stranger)
  await stranger.gateway.matching.join(detailsIn(region))

  await page.goto('/messages')
  await page.getByRole('link', { name: /夢友/ }).click()
  await page.getByRole('group', { name: '性別' }).getByRole('button', { name: '不透露' }).click()
  await page.getByRole('textbox', { name: '出生年' }).fill(String(Number(today.slice(0, 4)) - 25))
  await page.getByLabel('你的地區', { exact: true }).click()
  await page.getByRole('option', { name: isMobile ? '澎湖縣' : '金門縣' }).click()
  await page.getByRole('group', { name: '對方的地區' }).getByRole('button', { name: isMobile ? '澎湖縣' : '金門縣' }).click()
  await expectNoHorizontalOverflow(page)
  if (isMobile) await expectTouchTargets(page)
  await expectAccessible(page)
  await page.getByRole('button', { name: '加入夢友' }).click()

  await page.getByRole('button', { name: /^想聊聊/ }).click()
  await expect(page.getByText('已邀請，等對方回應')).toBeVisible()
  await expect(page.getByText(stranger.name)).toHaveCount(0)

  const other = await openAs(stranger)
  await other.goto('/messages/dream-friends')
  await other.getByRole('button', { name: /^接受/ }).click()
  await other.getByRole('group', { name: '話題' }).getByRole('button').first().click()
  await other.getByRole('button', { name: '傳送' }).click()

  const chat = page.getByRole('list', { name: '匿名聊天' }).getByRole('link')
  await page.goto('/messages/dream-friends')
  await chat.click()
  await expect(thread(page).getByRole('listitem').filter({ hasText: '對方說' })).toBeVisible(arrival)
  await input(page).fill('我也夢過')
  await page.getByRole('button', { name: '傳送' }).click()
  await expect(thread(other).getByText('我也夢過')).toBeVisible(arrival)
  await expect(page.getByText(stranger.name)).toHaveCount(0)
  await expect(other.getByText(member.name)).toHaveCount(0)
  await expectNoHorizontalOverflow(page)
  if (isMobile) await expectTouchTargets(page)
  await expectAccessible(page)
})

test('opens stage by stage until both recognise each other', async ({
  signedInPage: page,
  member,
  newMember,
  isMobile,
}) => {
  const region: Region = isMobile ? 'lienchiang' : 'taitung'
  const stranger = await newMember()
  for (const person of [member, stranger]) {
    await dreamAlike(person)
    await person.gateway.matching.join(detailsIn(region))
  }
  const code = await meet(member, stranger)
  await talk(code, member, stranger, 5)
  await page.goto(`/messages/dream-friends/${code}`)
  await page.getByRole('button', { name: /^星圖/ }).click()
  const stars = page.getByRole('dialog', { name: '星圖' })
  await expect(stars.getByRole('article')).toHaveCount(2)
  await page.keyboard.press('Escape')

  await talk(code, stranger, member, 25)
  await page.getByRole('button', { name: '認出彼此' }).click(arrival)
  await expect(page.getByRole('button', { name: '收回' })).toBeVisible()
  await stranger.gateway.matching.setReveal(code, true)
  await expect(page.getByRole('heading', { name: '你們認出彼此了' })).toBeVisible(arrival)
  await expectNoHorizontalOverflow(page)
  await page.getByRole('link', { name: '繼續聊天' }).click()
  await expect(page).toHaveURL(new RegExp(`/messages/${stranger.name}$`))
  await expect(thread(page).getByText('第 25 句').first()).toBeVisible()
  await expect(page.getByRole('button', { name: '加入圖片、影片或音訊' })).toBeVisible()
})

test('leaves and takes the details along', { tag: '@desktop' }, async ({ signedInPage: page, member }) => {
  await member.gateway.matching.join(detailsIn('overseas'))
  await page.goto('/settings')
  await openRow(page, '夢友')
  await page.getByRole('button', { name: '離開夢友' }).click()
  await page.getByRole('dialog', { name: '離開夢友' }).getByRole('button', { name: '離開', exact: true }).click()
  await expect(page.getByRole('link', { name: '看看夢友' })).toBeVisible()
  expect(await member.gateway.matching.profile()).toBeNull()
})
