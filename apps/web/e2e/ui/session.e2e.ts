import { expect, signIn, test } from '../fixtures'
import { consent, dayDreams, logOut, openToday, today } from './steps'

test('asks for age and terms at first login and keeps the session after reload', async ({ page, guard }) => {
  guard.allow(/409/)
  await page.goto('/')
  await signIn(page)
  const terms = page.getByRole('dialog', { name: '個人資料保護聲明與隱私權條款' })
  const accept = terms.getByRole('button', { name: '同意條款並完成註冊' })
  await expect(terms.getByText('這個 ID 可以使用')).toBeVisible()
  await expect(accept).toBeDisabled()
  await consent(page).check()
  await accept.click()
  await expect(page).toHaveURL(/\/calendar$/)
  await page.reload()
  await expect(page).toHaveURL(/\/calendar$/)
})

test('explains an expired session', async ({ signedInPage: page, guard }) => {
  guard.allow(/401/)
  // A request still under way would end the session before the reload does.
  await page.waitForLoadState('networkidle')
  const [session] = await page.context().cookies()
  await page.context().addCookies([{ ...session, value: 'expired' }])
  await page.reload()
  await expect(page.getByRole('status').getByText('登入已過期，請重新登入')).toBeVisible()
  await expect(page.getByRole('button', { name: '使用 Google 登入' })).toBeVisible()
})

test('leaves nothing of the previous user after logout', async ({ signedInPage: page, account, member, newMember, phrase }) => {
  await member.gateway.dreams.create({ date: today, description: phrase, visibility: 'private' })
  await openToday(page)
  await expect(dayDreams(page)).toHaveCount(1)
  await logOut(page)

  account.name = (await newMember()).name
  await page.reload()
  await signIn(page)
  await expect(page).toHaveURL(/\/calendar$/)
  await openToday(page)
  await expect(page.getByRole('textbox', { name: '夢境內容' })).toBeVisible()
  await expect(page.getByText(phrase)).toHaveCount(0)
})
