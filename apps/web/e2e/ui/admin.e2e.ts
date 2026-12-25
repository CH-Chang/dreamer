import { expect, test } from '../fixtures'
import { adminName } from '../names'
import { today } from './steps'

test('hides administration from everyone else', async ({ signedInPage: page }) => {
  await page.goto('/me')
  await expect(page.getByRole('link', { name: '設定' })).toBeVisible()
  await expect(page.getByRole('link', { name: '管理' })).toHaveCount(0)
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/calendar$/)
})

test('raises the default limit of everyone', { tag: '@desktop' }, async ({ member, openAs }) => {
  const monthly = async () => (await member.gateway.artworks.usage('video')).monthly_limit
  const raised = (await monthly()) + 1
  const admin = await openAs({ name: adminName })
  await admin.goto('/admin')
  await admin.getByRole('textbox', { name: '影片每月上限' }).fill(String(raised))
  await admin.getByRole('button', { name: '儲存預設' }).click()
  await expect(admin.getByText('已儲存')).toBeVisible()
  expect(await monthly()).toBe(raised)
})

test('changes the caps of the whole site', { tag: '@desktop' }, async ({ openAs }) => {
  const admin = await openAs({ name: adminName })
  await admin.goto('/admin')
  const form = admin.getByRole('form', { name: '全站上限' })
  await expect(form).toContainText('今天已用')
  await expect(form).toContainText('本月已用')
  await form.getByRole('textbox', { name: '文字全站每日上限' }).fill('499')
  await form.getByRole('textbox', { name: '文字全站每月上限' }).fill('4999')
  await form.getByRole('button', { name: '儲存全站上限' }).click()
  await expect(form.getByText('已儲存')).toBeVisible()
  await admin.reload()
  await expect(form.getByRole('textbox', { name: '文字全站每日上限' })).toHaveValue('499')
  await expect(form.getByRole('textbox', { name: '文字全站每月上限' })).toHaveValue('4999')
})

test('a lowered limit stops the next generation', async ({ signedInPage: page, member, openAs, phrase }) => {
  const { id } = await member.gateway.dreams.create({ date: today, title: phrase, description: phrase, visibility: 'private' })
  await page.goto(`/dream/${id}`)
  await page.getByRole('button', { name: '生成', exact: true }).click()
  await page.getByRole('button', { name: '生成漫畫' }).click()
  await expect(page.getByRole('img', { name: `${phrase}的漫畫` })).toBeVisible()

  const admin = await openAs({ name: adminName })
  await admin.goto('/me')
  await admin.getByRole('link', { name: '管理' }).click()
  await admin.getByRole('button', { name: '新增個人上限' }).click()
  await admin.getByRole('textbox', { name: '使用者的公開 ID' }).fill(`@${member.name}`)
  await admin.getByRole('textbox', { name: '每日上限', exact: true }).fill('1')
  await admin.getByRole('textbox', { name: '每月上限', exact: true }).fill('5')
  await admin.getByRole('button', { name: '儲存', exact: true }).click()
  await expect(admin.getByRole('listitem').filter({ hasText: `@${member.name}` })).toContainText(/每日 1\s*每月 5/)

  // This page still shows the old allowance, so the server has to refuse.
  await expect(
    member.gateway.artworks.begin({ dreamId: id, kind: 'comic', mode: 'system', withCharacter: false }),
  ).rejects.toThrow('429')
  await page.reload()
  await page.getByRole('button', { name: '生成', exact: true }).click()
  await expect(page.getByText('今日還有 0 次')).toBeVisible()
  await expect(page.getByRole('button', { name: '生成漫畫' })).toBeDisabled()
})
