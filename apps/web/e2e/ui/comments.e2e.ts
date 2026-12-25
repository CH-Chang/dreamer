import { expect, test } from '../fixtures'
import { today } from './steps'

test('two users comment, reply, mention and delete', async ({ signedInPage: page, member, newMember, openAs, phrase }) => {
  const dream = await member.gateway.dreams.create({ date: today, title: phrase, description: '海', visibility: 'public' })
  const visitor = await newMember()
  const visitorPage = await openAs(visitor)
  await visitorPage.goto(`/dream/${dream.id}`)
  await visitorPage.getByRole('textbox', { name: '留言' }).fill('好美的夢')
  await visitorPage.getByRole('button', { name: '送出' }).click()
  await expect(visitorPage.getByRole('listitem').filter({ hasText: '好美的夢' })).toBeVisible()

  await page.goto(`/dream/${dream.id}`)
  const comment = page.getByRole('listitem').filter({ hasText: '好美的夢' }).first()
  await comment.getByRole('button', { name: '回覆' }).click()
  const reply = comment.getByRole('textbox', { name: '回覆' })
  await reply.pressSequentially(`@${visitor.name.slice(0, 7)}`)
  await page.getByRole('option', { name: `@${visitor.name}` }).click()
  await reply.press('End')
  await reply.pressSequentially('謝謝')
  await comment.getByRole('button', { name: '送出' }).click()
  await expect(comment.getByRole('listitem')).toContainText('謝謝')
  const [first, second] = await member.gateway.comments.list(dream.id)
  expect(second).toMatchObject({ parent_id: first.id, mentions: [{ handle: visitor.name }] })

  await comment.getByRole('button', { name: '刪除' }).first().click()
  await page.getByRole('alertdialog', { name: '刪除留言' }).getByRole('button', { name: '刪除' }).click()
  await expect(page.getByText('好美的夢')).toHaveCount(0)
  expect(await member.gateway.comments.list(dream.id)).toEqual([])
})

test('gives another user no way to change or see private data', async ({ signedInPage: page, guard, newMember, phrase }) => {
  guard.allow(/404/)
  const { gateway } = await newMember()
  const open = await gateway.dreams.create({ date: today, title: phrase, description: '海', visibility: 'public' })
  const hidden = await gateway.dreams.create({ date: today, description: `${phrase} 秘密`, visibility: 'private' })

  await page.goto(`/dream/${open.id}`)
  await expect(page.getByRole('heading', { name: phrase })).toBeVisible()
  for (const name of ['編輯', '刪除', '生成']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
  }
  await page.goto(`/dream/${hidden.id}`)
  await expect(page.getByRole('heading', { name: '找不到這個夢境' })).toBeVisible()
  await expect(page.getByText('秘密')).toHaveCount(0)
})
