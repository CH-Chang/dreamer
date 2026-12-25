import { expect, test } from '../fixtures'
import { loseFromDrive, uploadToDrive } from '../google'
import { today } from './steps'

test('keeps the text of a dream whose comic left Drive', async ({ signedInPage: page, request, member, newMember, openAs, guard, phrase }) => {
  guard.allow(/404|409/)
  const { gateway, name } = member
  const dream = await gateway.dreams.create({ date: today, description: phrase, visibility: 'public' })
  const { id } = await gateway.artworks.begin({ dreamId: dream.id, kind: 'comic', mode: 'system', withCharacter: false })
  const fileId = await uploadToDrive(request, name)
  await gateway.artworks.finish(id, `drive://${fileId}`)
  await loseFromDrive(request, name, fileId)

  const visitor = await openAs({ name: (await newMember()).name })
  await visitor.goto(`/dream/${dream.id}`)
  await expect(visitor.getByRole('heading', { name: '找不到這個夢境' })).toBeVisible()

  await page.goto(`/dream/${dream.id}`)
  await expect(page.getByText('漫畫已遺失')).toBeVisible()
  await expect(page.getByText(phrase)).toBeVisible()
  await page.getByRole('button', { name: '重新檢查' }).click()
  await expect(page.getByText('雲端硬碟裡還是找不到這個檔案')).toBeVisible()
  await page.getByRole('button', { name: '編輯紀錄' }).click()
  await expect(page.getByRole('list', { name: '編輯紀錄' })).toContainText('漫畫已遺失')
  await page.getByRole('button', { name: '移除紀錄' }).click()
  await expect(page.getByRole('button', { name: '重新檢查' })).toHaveCount(0)
})
