import { readFile } from 'node:fs/promises'
import { expect, test } from '../fixtures'
import { uploadToDrive } from '../google'
import { expectAccessible, expectNoHorizontalOverflow } from '../page-checks'
import { openRow, today } from './steps'

test('leaves a thing behind, and turns the dream into a card', async ({ signedInPage: page, member, phrase }) => {
  const { id } = await member.gateway.dreams.create({ date: today, title: phrase, description: '森林裡有月光', visibility: 'private' })
  const sent: string[] = []
  await page.goto(`/dream/${id}`, { waitUntil: 'networkidle' })
  page.on('request', (request) => request.method() === 'POST' && sent.push(request.postData() ?? ''))

  await openRow(page, '這個夢留下了一件東西')
  await expect(page.getByRole('dialog')).toContainText('因為夢見了')
  await expectAccessible(page)
  await page.getByRole('button', { name: '關閉' }).click()

  await openRow(page, '把夢做成明信片')
  for (const [label, width, height] of [['明信片', 1748, 1181], ['藏書票', 945, 1417]] as const) {
    await page.getByRole('radio', { name: label }).check()
    await expect(page.getByRole('img', { name: `${label}：${phrase}` })).toBeVisible({ timeout: 20_000 })
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: '下載' }).click()
    const file = await download
    expect(file.suggestedFilename()).toBe(`夢貘-${label}-${today}.png`)
    const picture = await readFile(await file.path())
    expect([picture.readUInt32BE(16), picture.readUInt32BE(20)]).toEqual([width, height])
  }
  await expectNoHorizontalOverflow(page)
  await expectAccessible(page)
  expect(sent.join('\n')).not.toContain('森林裡有月光')
})

test('puts the comic of a dream on its postcard', async ({ signedInPage: page, request, member, phrase }) => {
  const { id: dreamId } = await member.gateway.dreams.create({ date: today, title: phrase, description: '海', visibility: 'private' })
  const { id } = await member.gateway.artworks.begin({ dreamId, kind: 'comic', mode: 'system', withCharacter: false })
  await member.gateway.artworks.finish(id, `drive://${await uploadToDrive(request, member.name)}`)
  await page.goto(`/dream/${dreamId}`)
  await openRow(page, '把夢做成明信片')
  await expect(page.getByRole('img', { name: `明信片：${phrase}` })).toBeVisible({ timeout: 20_000 })
})
