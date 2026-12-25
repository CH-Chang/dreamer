import { expect, test as base, type Page } from '@playwright/test'
import type { Outcome } from './google-api'
import { fakeGoogle, scriptGoogle, type GoogleAccount } from './google'
import { Guard } from './guard'
import { registerMember, type Member } from './member'
import { uniqueName } from './names'

interface Fixtures {
  guard: Guard
  account: GoogleAccount
  phrase: string
  vertex: (...outcomes: Outcome[]) => Promise<void>
  newMember: () => Promise<Member>
  member: Member
  openAs: (account: GoogleAccount) => Promise<Page>
  signedInPage: Page
}

export async function signIn(page: Page) {
  await page.getByRole('button', { name: '使用 Google 登入' }).click()
}

export const test = base.extend<Fixtures>({
  guard: [
    async ({}, provide) => {
      const guard = new Guard()
      await provide(guard)
      guard.expectClean()
    },
    { auto: true },
  ],
  account: async ({}, provide) => provide({ name: uniqueName('user') }),
  phrase: async ({}, provide) => provide(uniqueName('dream')),
  vertex: async ({ request, phrase }, provide) => provide((...outcomes) => scriptGoogle(request, phrase, outcomes)),
  newMember: async ({ request }, provide) => provide(() => registerMember(request, uniqueName('user'))),
  member: async ({ request, account }, provide) => provide(await registerMember(request, account.name)),
  context: async ({ context, baseURL, account, guard }, provide) => {
    guard.watch(context)
    await fakeGoogle(context, baseURL!, account, guard)
    await provide(context)
  },
  openAs: async ({ browser, baseURL, guard }, provide) => {
    const pages: Page[] = []
    await provide(async (account) => {
      const context = await browser.newContext()
      guard.watch(context)
      await fakeGoogle(context, baseURL!, account, guard)
      const page = await context.newPage()
      pages.push(page)
      await openSignedIn(page)
      return page
    })
    await Promise.all(pages.map((page) => page.context().close()))
  },
  signedInPage: async ({ page, member: _member }, provide) => {
    await openSignedIn(page)
    await provide(page)
  },
})

async function openSignedIn(page: Page) {
  await page.goto('/')
  await signIn(page)
  await expect(page).toHaveURL(/\/calendar$/)
}

export { expect }
