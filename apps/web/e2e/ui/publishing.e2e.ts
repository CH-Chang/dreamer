import { expect, test } from '../fixtures'
import { dayDreams, openPublishStep, openToday, publishStep } from './steps'

test.use({ contextOptions: { reducedMotion: 'no-preference' } })

test('publishes in public by default and turns private afterwards', async ({ signedInPage: page, guard, member, newMember, openAs, phrase }) => {
  guard.allow(/404/)
  await openToday(page)
  await openPublishStep(page, phrase)
  const step = publishStep(page)
  await expect(step.getByRole('radio', { name: '公開' })).toBeChecked()
  await expect(step.getByText('任何人都能看到這個夢')).toBeVisible()
  await step.getByRole('radio', { name: '午睡' }).check()
  await step.getByRole('button', { name: '發布' }).click()
  await expect(dayDreams(page)).toContainText('午睡 · 公開')

  const [{ id }] = await member.gateway.dreams.listAll()
  const reader = await openAs(await newMember())
  await reader.goto(`/dream/${id}`)
  await expect(reader.getByText(phrase)).toBeVisible()

  await dayDreams(page).getByRole('link').click()
  await page.getByRole('button', { name: '編輯', exact: true }).click()
  await page.getByRole('radio', { name: '私人' }).check()
  await page.getByRole('button', { name: '儲存' }).click()
  await expect(page.getByText('午睡 · 私人')).toBeVisible()
  await reader.reload()
  await expect(reader.getByRole('heading', { name: '找不到這個夢境' })).toBeVisible()
})

test('publishes in private', async ({ signedInPage: page, member, phrase }) => {
  await openToday(page)
  await openPublishStep(page, phrase)
  await publishStep(page).getByRole('radio', { name: '私人' }).check()
  await publishStep(page).getByRole('button', { name: '收進日記' }).click()
  await expect(dayDreams(page)).toContainText('夜裡 · 私人')
  expect(await member.gateway.dreams.listAll()).toMatchObject([{ visibility: 'private', kind: 'night' }])
})
