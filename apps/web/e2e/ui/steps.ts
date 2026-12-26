import type { Page } from '@playwright/test'
import { expect } from '../fixtures'

export const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format()

const [, month, day] = today.split('-').map(Number)

export const todayCell = (page: Page) => page.getByRole('button', { name: new RegExp(`^${month}月${day}日`) })

export const dayDreams = (page: Page) => page.getByRole('list', { name: '當日夢境' }).getByRole('listitem')

export async function openToday(page: Page) {
  await page.goto('/calendar')
  await todayCell(page).click()
}

export const publishStep = (page: Page) => page.getByRole('dialog', { name: '發布夢境' })

export async function openPublishStep(page: Page, description: string) {
  await page.getByRole('textbox', { name: '夢境內容' }).fill(description)
  await page.getByRole('button', { name: '封進信裡' }).click()
}

export async function writeDream(page: Page, description: string) {
  await openPublishStep(page, description)
  await publishStep(page).getByRole('button', { name: '發布' }).click()
}

export const consent = (page: Page) => page.getByRole('checkbox', { name: '我已滿 18 歲，並同意服務條款與隱私權聲明' })

// The first connection of an account asks for its consent.
export async function connectDrive(page: Page) {
  await page.getByRole('radio', { name: /Google Drive/ }).check()
  await page.getByRole('button', { name: '繼續' }).click()
  await page.getByRole('button', { name: '連接 Google Drive' }).click()
  await consent(page).check()
  await page.getByRole('button', { name: '同意並繼續' }).click()
  await expect(page.getByRole('heading', { name: 'AI 設定' })).toBeVisible()
}

export async function startDriveDiary(page: Page) {
  await connectDrive(page)
  await page.getByRole('button', { name: '先略過' }).click()
  await expect(page).toHaveURL(/\/calendar$/)
}

export const openRow = (page: Page, label: string) =>
  page.getByRole('main').getByRole('button', { name: label }).click()

export async function logOut(page: Page) {
  await page.goto('/me')
  await page.getByRole('button', { name: '登出' }).click()
  await expect(page.getByRole('button', { name: '使用 Google 登入' })).toBeVisible()
}

export async function deleteWithConfirm(page: Page, title: string) {
  await page.getByRole('button', { name: '刪除', exact: true }).click()
  const dialog = page.getByRole('alertdialog', { name: title })
  await dialog.getByRole('button', { name: '刪除' }).click()
  await expect(dialog).toBeHidden()
}
