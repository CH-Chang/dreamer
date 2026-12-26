import { expect, test } from '../fixtures'

test.use({
  permissions: ['microphone'],
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    proxy: { server: 'http://127.0.0.1:9', bypass: 'localhost' },
  },
})

test('records a message, listens to it and sends it', { tag: '@desktop' }, async ({ signedInPage: page, member, newMember }) => {
  const friend = await newMember()
  await member.gateway.social.follow(friend.name)
  await friend.gateway.social.follow(member.name)
  await page.goto(`/messages/${friend.name}`)
  await page.getByRole('button', { name: '錄音' }).click()
  await expect(page.getByText('錄音中')).toBeVisible()
  await expect(page.getByText('0:02 / 5:00')).toBeVisible()
  await page.getByRole('button', { name: '完成錄音' }).click()
  await expect(page.getByRole('button', { name: /^播放錄音/ })).toBeEnabled()
  await page.getByRole('button', { name: '傳送' }).click()
  await expect
    .poll(async () => (await friend.gateway.messages.list(member.name)).items[0]?.attachment)
    .toMatchObject({ kind: 'audio' })
})
