import { expect, signIn, test } from '../fixtures'
import { chooseFullMotion } from '../page-checks'
import { today } from './steps'

test.describe('in motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })
  test.beforeEach(({ page }) => chooseFullMotion(page))

  test('walks from the landing page to a public dream', async ({ page, member, phrase }) => {
    await member.gateway.dreams.create({ date: today, title: phrase, description: `${phrase} 海底的月亮`, visibility: 'public' })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: '夢貘', level: 1 })).toBeVisible()
    await page.getByRole('link', { name: '探索' }).click()
    await page.getByRole('link', { name: phrase }).first().click()
    await page.getByRole('heading', { name: phrase }).getByRole('link').click()
    await expect(page).toHaveURL(/\/dream\//)
    await expect(page.getByRole('heading', { name: phrase })).toBeVisible()
    await expect(page.getByText(`${phrase} 海底的月亮`)).toBeVisible()
    await expect(page.getByRole('button', { name: '編輯', exact: true })).toHaveCount(0)
  })
})

test('shows a private dream as not found', async ({ page, guard, member, phrase }) => {
  guard.allow(/404/)
  const { id } = await member.gateway.dreams.create({ date: today, description: phrase, visibility: 'private' })
  await page.goto(`/dream/${id}`)
  await expect(page.getByRole('heading', { name: '找不到這個夢境' })).toBeVisible()
  await expect(page.getByText(phrase)).toHaveCount(0)
})

test('returns to the requested page after login', async ({ page, member }) => {
  await member.gateway.categories.create({ name: '海洋' })
  await page.goto('/categories')
  await signIn(page)
  await expect(page).toHaveURL(/\/categories$/)
  await expect(page.getByText('海洋')).toBeVisible()
})
