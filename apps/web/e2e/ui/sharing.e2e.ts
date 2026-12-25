import { expect, test } from '../fixtures'
import { today } from './steps'

test('reads, shares and comments from the feed', async ({ signedInPage: page, member, phrase }) => {
  const { id } = await member.gateway.dreams.create({
    date: today,
    title: phrase,
    description: `${'海'.repeat(200)}沉到最底`,
    visibility: 'public',
  })
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  const copied = () => page.evaluate(() => navigator.clipboard.readText())

  await page.goto(`/feed?author=${member.name}`)
  const dream = page.getByRole('region', { name: phrase })
  await expect(dream.getByText('沉到最底')).toHaveCount(0)
  await dream.getByRole('button', { name: '看全文' }).click()
  const text = page.getByRole('dialog', { name: phrase })
  await expect(text).toContainText('沉到最底')
  await text.getByRole('button', { name: '關閉' }).click()

  await dream.getByRole('button', { name: '分享' }).click()
  await expect(dream.getByText('已複製')).toBeVisible()
  expect(await copied()).toContain(`/dream/${id}`)

  await dream.getByRole('button', { name: '看留言' }).click()
  const comments = page.getByRole('dialog', { name: '留言' })
  await comments.getByRole('textbox', { name: '留言' }).fill('好美的夢')
  await comments.getByRole('button', { name: '送出' }).click()
  await expect(comments.getByRole('listitem')).toContainText('好美的夢')
  await comments.getByRole('button', { name: '關閉' }).click()
  await expect(dream.getByRole('button', { name: '看留言，1 則' })).toBeVisible()

  await dream.getByRole('link', { name: '夢境頁' }).click()
  await page.evaluate(() => navigator.clipboard.writeText(''))
  await page.getByRole('button', { name: '複製連結' }).click()
  await expect(page.getByText('已複製連結')).toBeVisible()
  expect(await copied()).toContain(`/dream/${id}`)
  for (const name of ['X', 'Threads', 'Facebook']) {
    await expect(page.getByRole('link', { name: `分享到 ${name}` })).toHaveAttribute('href', new RegExp(encodeURIComponent(`/dream/${id}`)))
  }
})
