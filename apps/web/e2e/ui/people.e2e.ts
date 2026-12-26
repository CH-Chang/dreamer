import { expect, signIn, test } from '../fixtures'
import { adminName } from '../names'
import { expectAccessible } from '../page-checks'
import { openRow, today } from './steps'

test('a visitor signs in to follow and comes back', async ({ page, member: _member, newMember }) => {
  const author = await newMember()
  await page.goto(`/@${author.name}`)
  await page.getByRole('button', { name: `關注 ${author.name}` }).click()
  await page.getByRole('dialog', { name: `登入後關注 ${author.name}` }).getByRole('link', { name: '登入' }).click()
  await signIn(page)
  await expect(page).toHaveURL(new RegExp(`/@${author.name}$`))
  await page.getByRole('button', { name: `關注 ${author.name}` }).click()
  await expect(page.getByRole('button', { name: `已關注 ${author.name}` })).toBeVisible()
  await expect(page.getByRole('link', { name: '關注者 1' })).toBeVisible()
})

test('two people become friends, and stop being so', async ({ signedInPage: page, member, newMember }) => {
  const friend = await newMember()
  await friend.gateway.social.follow(member.name)
  await page.goto('/me')
  await page.getByRole('link', { name: '關注者 1' }).click()
  await page.getByRole('button', { name: `回關 ${friend.name}` }).click()
  await expect(page.getByRole('button', { name: `好友 ${friend.name}` })).toBeVisible()
  await expect.poll(async () => (await friend.gateway.social.friends()).items.length).toBe(1)

  await page.goto('/me')
  await page.getByRole('link', { name: '好友' }).click()
  const friends = page.getByRole('list', { name: '好友' })
  await expect(friends.getByRole('link', { name: `傳訊息給 ${friend.name}` })).toBeVisible()
  await expectAccessible(page)
  await friends.getByRole('button', { name: `好友 ${friend.name}` }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '取消關注' }).click()
  await expect(friends.getByRole('button', { name: `回關 ${friend.name}` })).toBeVisible()
  await expect.poll(async () => (await friend.gateway.social.friends()).items).toEqual([])
})

test('explores only the people one follows', async ({ signedInPage: page, member, newMember, phrase }) => {
  const [followed, other] = [await newMember(), await newMember()]
  for (const { name, gateway } of [followed, other]) {
    await gateway.dreams.create({ date: today, title: `${phrase} ${name}`, description: '海', visibility: 'public' })
  }
  await page.goto('/explore')
  await page.getByRole('button', { name: '關注中' }).click()
  await expect(page.getByText(/還沒有關注任何人/)).toBeVisible()
  await member.gateway.social.follow(followed.name)
  await page.reload()
  const tiles = page.getByRole('list', { name: '公開的夢' }).getByRole('link', { name: phrase })
  await expect(tiles).toHaveCount(1)
  await tiles.click()
  await expect(page.getByRole('region', { name: `${phrase} ${followed.name}` })).toBeInViewport({ ratio: 0.9 })
  await page.getByRole('button', { name: '離開' }).click()
  await expect(page.getByRole('button', { name: '關注中' })).toHaveAttribute('aria-pressed', 'true')
})

test('blocks from a comment and unblocks in the settings', async ({ signedInPage: page, member, newMember, phrase }) => {
  const stranger = await newMember()
  const { id } = await member.gateway.dreams.create({ date: today, title: phrase, description: '海', visibility: 'public' })
  await stranger.gateway.comments.create({ target_type: 'dream', target_id: id, content: '討厭的留言' })
  await page.goto(`/dream/${id}`)
  await page.getByRole('button', { name: `${stranger.name} 的更多選項` }).click()
  await page.getByRole('button', { name: '封鎖', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: `封鎖 ${stranger.name}` })
  await dialog.getByRole('button', { name: '封鎖' }).click()
  await expect(page.getByText('討厭的留言')).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('還沒有留言')).toBeVisible()

  await page.goto('/settings')
  await openRow(page, '封鎖名單')
  await page.getByRole('button', { name: `解除封鎖 ${stranger.name}` }).click()
  await expect.poll(async () => (await member.gateway.social.blocked()).items).toEqual([])
  await page.goto(`/dream/${id}`)
  await expect(page.getByText('討厭的留言')).toBeVisible()
})

test('an admin resolves a reported comment', async ({ signedInPage: page, member, newMember, openAs, phrase }) => {
  const reported = await newMember()
  const { id } = await member.gateway.dreams.create({ date: today, title: phrase, description: '海', visibility: 'public' })
  await reported.gateway.comments.create({ target_type: 'dream', target_id: id, content: `${phrase} 廣告` })
  await page.goto(`/dream/${id}`)
  await page.getByRole('button', { name: `${reported.name} 的更多選項` }).click()
  await page.getByRole('button', { name: '檢舉留言' }).click()
  const dialog = page.getByRole('dialog', { name: `檢舉 ${reported.name} 的留言` })
  await dialog.getByRole('radio', { name: '垃圾訊息或廣告' }).check()
  await expectAccessible(page)
  await dialog.getByRole('button', { name: '送出檢舉' }).click()
  await expect(dialog.getByText('謝謝你的檢舉')).toBeVisible()

  const admin = await openAs({ name: adminName })
  await admin.goto('/admin')
  const report = admin.getByRole('list', { name: '檢舉' }).getByRole('listitem').filter({ hasText: `@${reported.name}` })
  await expect(report).toContainText('垃圾訊息或廣告')
  await expect(report).toContainText(`${phrase} 廣告`)
  await expect(report.getByRole('link', { name: '前往夢境' })).toHaveAttribute('href', `/dream/${id}`)
  const resolved = admin.waitForResponse('**/api/social/resolveReport')
  await report.getByRole('button', { name: /^處理完成/ }).click()
  await expect(report).toHaveCount(0)
  await resolved
  await admin.reload()
  await expect(admin.getByRole('heading', { name: '檢舉' })).toBeVisible()
  await expect(report).toHaveCount(0)
})
