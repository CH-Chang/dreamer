import type { Page } from '@playwright/test'
import { expect, signIn, test } from '../fixtures'
import { picture } from '../google-api'
import { emailOf, uniqueName } from '../names'
import { today } from './steps'

test('refuses a taken handle at registration and keeps the chosen one', async ({ page, guard, newMember, account }) => {
  guard.allow(/409/)
  const other = await newMember()
  await page.goto('/')
  await signIn(page)
  const handle = page.getByRole('textbox', { name: '公開 ID' })
  await expect(handle).not.toHaveValue(new RegExp(account.name))
  await handle.fill(other.name)
  await expect(page.getByText('這個 ID 已有人使用')).toBeVisible()
  await page.getByRole('checkbox').check()
  await expect(page.getByRole('button', { name: '同意條款並完成註冊' })).toBeDisabled()
  await handle.fill(account.name)
  await expect(page.getByText('這個 ID 可以使用')).toBeVisible()
  await page.getByRole('button', { name: '同意條款並完成註冊' }).click()
  await expect(page).toHaveURL(/\/calendar$/)
  await page.goto('/me')
  await expect(page.getByText(`@${account.name}`)).toBeVisible()
})

test('sends signed-in people from the landing page to the calendar', async ({ signedInPage: page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/calendar$/)
  await expect(page.getByRole('navigation', { name: '主選單' }).getByRole('link')).toHaveText(['日曆', '探索', '夢境', '訊息', '我的'])
})

test('shows an author page without private dreams or email', async ({ signedInPage: page, member, newMember, phrase }) => {
  const author = await newMember()
  const { id } = await author.gateway.dreams.create({ date: today, title: `${phrase} 公開`, description: '海', visibility: 'public' })
  await author.gateway.dreams.create({ date: today, title: `${phrase} 私人`, description: '海', visibility: 'private' })
  await author.gateway.comments.create({ target_type: 'dream', target_id: id, content: `@${member.name} 你好` })

  const answers: Promise<string>[] = []
  page.on('response', (response) => {
    if (response.url().includes('/api/')) answers.push(response.text().catch(() => ''))
  })
  await page.goto(`/@${author.name}`)
  await expect(page.getByRole('heading', { name: author.name })).toBeVisible()
  await expect(page.getByRole('link', { name: `${phrase} 公開` })).toBeVisible()
  await expect(page.getByText(`${phrase} 私人`)).toHaveCount(0)
  await page.goto('/explore')
  await expect(page.getByRole('list', { name: '公開的夢' }).getByRole('link').first()).toBeVisible()
  await page.goto(`/dream/${id}`)
  await expect(page.getByText('你好')).toBeVisible()
  await expect(page.getByRole('link', { name: '我的' })).toBeVisible()

  const bodies = (await Promise.all(answers)).join('\n').replaceAll(emailOf(member.name), '')
  expect(bodies).toContain(author.name)
  expect(bodies).not.toContain('@e2e.test')
})

const avatar = (page: Page) => page.getByRole('main').locator('.omen-avatar img')

test('changes the profile and shows it to others', async ({ signedInPage: page, guard, member, newMember, openAs }) => {
  guard.allow(/409/)
  const handle = uniqueName('moon')
  await page.goto('/me/edit')
  await page
    .getByLabel('選擇大頭照')
    .setInputFiles({ name: 'moon.png', mimeType: 'image/png', buffer: Buffer.from(picture, 'base64') })
  await expect(avatar(page)).toBeVisible()
  await page.getByRole('textbox', { name: '名稱' }).fill('月下的人')
  await page.getByRole('textbox', { name: '公開 ID' }).fill(handle)
  await page.getByRole('textbox', { name: '自我介紹' }).fill('愛作夢的人')
  await page.getByRole('button', { name: '儲存' }).click()
  await expect(page).toHaveURL(/\/me$/)
  const reader = await openAs(await newMember())
  await reader.goto(`/@${handle}`)
  await expect(reader.getByRole('heading', { name: '月下的人' })).toBeVisible()
  await expect(reader.getByText('愛作夢的人')).toBeVisible()
  await expect(avatar(reader)).toBeVisible()
  await reader.goto(`/@${member.name}`)
  await expect(reader.getByRole('heading', { name: '找不到這位作夢的人' })).toBeVisible()

  await page.goto('/me/edit')
  await page.getByRole('textbox', { name: '公開 ID' }).fill(member.name)
  await page.getByRole('button', { name: '儲存' }).click()
  await expect(page.getByRole('alert')).toContainText('30 天')
})

test('deletes the account after its handle is typed', async ({ signedInPage: page, guard, member, phrase }) => {
  guard.allow(/401|404/)
  const { id } = await member.gateway.dreams.create({ date: today, description: phrase, visibility: 'public' })
  await page.goto('/settings')
  await page.getByRole('button', { name: '刪除帳號' }).click()
  const dialog = page.getByRole('alertdialog', { name: '刪除帳號' })
  await expect(dialog.getByRole('button', { name: '永久刪除' })).toBeDisabled()
  await dialog.getByRole('textbox').fill(member.name)
  await dialog.getByRole('button', { name: '永久刪除' }).click()
  await expect(page.getByRole('button', { name: '使用 Google 登入' })).toBeVisible()
  expect(await page.context().cookies()).toEqual([])
  await page.goto(`/dream/${id}`)
  await expect(page.getByRole('heading', { name: '找不到這個夢境' })).toBeVisible()
})
