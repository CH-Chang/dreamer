import type { Page } from '@playwright/test'
import { expect, signIn, test } from '../fixtures'
import { createAuthenticator } from '../totp'
import { logOut, openRow } from './steps'

const confirmation = (page: Page) => page.getByRole('dialog', { name: '確認是你', exact: true })
const secondStep = (page: Page) => page.getByRole('dialog', { name: '再確認一次是你' })
const codeField = (page: Page) => page.getByRole('textbox', { name: '驗證器上的六位數字' })
const savedCodes = (page: Page) => page.getByRole('alertdialog', { name: '存好備用碼' })

async function saveCodes(page: Page) {
  await expect(savedCodes(page).getByRole('listitem')).toHaveCount(10)
  const codes = await savedCodes(page).getByRole('listitem').allTextContents()
  await savedCodes(page).getByRole('button', { name: '我已經存好' }).click()
  await expect(savedCodes(page)).toBeHidden()
  return codes
}

test('switches two steps on, signs in with a code and a recovery code, and deletes the account', async ({
  signedInPage: page,
  guard,
  account,
  member,
  openAs,
}) => {
  guard.allow(/409|401|403/)
  const other = await openAs(account)
  await page.goto('/settings')
  await page.getByRole('button', { name: '開啟兩步驟驗證' }).click()
  await confirmation(page).getByRole('button', { name: '使用 Google 登入' }).click()

  const setup = page.getByRole('dialog', { name: '設定驗證器 App' })
  await expect(setup.getByRole('img', { name: '驗證器的 QR Code' })).toBeVisible()
  const nextCode = createAuthenticator((await setup.locator('code').innerText()).replaceAll(' ', ''))
  await codeField(page).fill(nextCode())
  await expect(savedCodes(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(savedCodes(page).getByRole('alert')).toBeVisible()
  const codes = await saveCodes(page)
  await expect(page.getByText('剩 10 組')).toBeVisible()

  await other.goto('/settings')
  await expect(other.getByRole('button', { name: '使用 Google 登入' })).toBeVisible()
  await expect(other.getByText('登入已過期，請重新登入')).toBeVisible()

  await logOut(page)
  await signIn(page)
  await expect(secondStep(page)).toBeVisible()
  await page.reload()
  await signIn(page)
  await codeField(page).fill(nextCode())
  await expect(page).toHaveURL(/\/calendar$/)

  await logOut(page)
  await signIn(page)
  await secondStep(page).getByRole('button', { name: '改用備用碼' }).click()
  const recovery = secondStep(page).getByRole('textbox', { name: '備用碼' })
  await recovery.fill('aaaa-aaaa-aaaa')
  await recovery.press('Enter')
  await expect(secondStep(page).getByRole('alert')).toBeVisible()
  await recovery.fill(codes[0])
  await recovery.press('Enter')
  await expect(page).toHaveURL(/\/calendar$/)
  await page.goto('/settings')
  await expect(page.getByText('剩 9 組')).toBeVisible()

  await page.getByRole('button', { name: '刪除帳號' }).click()
  const deletion = page.getByRole('alertdialog', { name: '刪除帳號' })
  await deletion.getByRole('textbox').fill(member.name)
  await deletion.getByRole('button', { name: '永久刪除' }).click()
  await confirmation(page).getByRole('button', { name: '改用備用碼' }).click()
  await confirmation(page).getByRole('textbox', { name: '備用碼' }).fill(codes[1])
  await confirmation(page).getByRole('button', { name: '繼續' }).click()
  await expect(page.getByRole('button', { name: '使用 Google 登入' })).toBeVisible()
  expect(await page.context().cookies()).toEqual([])
})

test('adds a passkey, signs in with it and removes it @desktop', async ({ signedInPage: page, guard }) => {
  guard.allow(/409|401|403/)
  const devtools = await page.context().newCDPSession(page)
  await devtools.send('WebAuthn.enable')
  await devtools.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })

  await page.goto('/settings')
  await openRow(page, '通行密鑰')
  await page.getByRole('button', { name: '新增通行密鑰' }).click()
  await confirmation(page).getByRole('button', { name: '使用 Google 登入' }).click()
  const passkeys = page.getByRole('list', { name: '通行密鑰' })
  await expect(passkeys.getByRole('listitem')).toHaveCount(1)
  await passkeys.getByRole('button', { name: /^重新命名/ }).click()
  await page.getByRole('textbox', { name: '名稱', exact: true }).fill('書房的電腦')
  await page.getByRole('button', { name: '儲存', exact: true }).click()
  await expect(passkeys).toContainText('書房的電腦')

  await page.getByRole('dialog', { name: '通行密鑰' }).getByRole('button', { name: '關閉' }).click()
  await page.getByRole('button', { name: '開啟兩步驟驗證' }).click()
  await saveCodes(page)

  await logOut(page)
  await page.getByRole('button', { name: '使用通行密鑰登入' }).click()
  await expect(page).toHaveURL(/\/calendar$/)

  await logOut(page)
  await signIn(page)
  await secondStep(page).getByRole('button', { name: '使用通行密鑰' }).click()
  await expect(page).toHaveURL(/\/calendar$/)

  await page.goto('/settings')
  await openRow(page, '通行密鑰')
  await passkeys.getByRole('button', { name: '移除 書房的電腦' }).click()
  await page.getByRole('dialog', { name: '移除通行密鑰' }).getByRole('button', { name: '移除' }).click()
  await confirmation(page).getByRole('button', { name: '使用通行密鑰' }).click()
  await expect(passkeys).toBeHidden()
  await expect(page.getByRole('button', { name: '開啟兩步驟驗證' })).toBeVisible()
})
