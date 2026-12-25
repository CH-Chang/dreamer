import { expect, test } from '../fixtures'
import { adminName } from '../names'
import { expectNoHorizontalOverflow } from '../page-checks'
import { today } from '../ui/steps'

test('an admin chooses the model of the next comic', async ({ member, openAs, phrase }) => {
  const choice = { model: 'gemini-nano-banana-3', options: { size: '1K', ratio: '3:4' } }
  await expect(member.gateway.models.save('comic', choice)).rejects.toThrow('403')

  const admin = await openAs({ name: adminName })
  await admin.goto('/admin')
  const comic = admin.getByRole('region', { name: '漫畫' })
  await comic.getByRole('combobox', { name: '漫畫模型' }).click()
  await admin.getByRole('option', { name: /Nano Banana 3/ }).click()
  await comic.getByRole('radio', { name: '3:4' }).check({ force: true })
  await admin.getByRole('button', { name: '儲存模型' }).click()
  await expect(admin.getByText('已儲存')).toBeVisible()
  await admin.setViewportSize({ width: 360, height: 740 })
  await expectNoHorizontalOverflow(admin)

  const dream = await member.gateway.dreams.create({ date: today, description: phrase, visibility: 'private' })
  const artwork = await member.gateway.artworks.begin({
    dreamId: dream.id,
    kind: 'comic',
    mode: 'system',
    withCharacter: false,
  })
  expect(artwork).toMatchObject(choice)
  expect((await member.post(`ai/artworks/${artwork.id}`)).status()).toBe(200)
})
