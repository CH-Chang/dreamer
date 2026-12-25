import type { ArtworkKind } from '@dreamer/core'
import { expect, test } from '../fixtures'
import { registerMember, type Member } from '../member'
import { adminName } from '../names'

const beginFor = async ({ gateway }: Member, description: string, kind: ArtworkKind) => {
  const dream = await gateway.dreams.create({ date: '2026-12-01', description, visibility: 'private' })
  return gateway.artworks.begin({ dreamId: dream.id, kind, mode: 'system', withCharacter: false })
}

test('stops a user at the personal limit without touching others', async ({ request, member, newMember, phrase }) => {
  const other = await newMember()
  const admin = await registerMember(request, adminName)
  await admin.gateway.rateLimits.save({ type: 'comic', scope: member.name, daily_limit: 1, monthly_limit: 5 })
  await expect(member.gateway.rateLimits.list()).rejects.toThrow('403')

  const { id } = await beginFor(member, phrase, 'comic')
  expect((await member.post(`ai/artworks/${id}`)).status()).toBe(200)
  expect(await member.gateway.artworks.usage('comic')).toEqual({ daily: 1, monthly: 1, daily_limit: 1, monthly_limit: 5 })
  await expect(beginFor(member, phrase, 'comic')).rejects.toThrow('429')
  await beginFor(other, phrase, 'comic')
})

test('gives the slot back when Vertex has no quota, then succeeds on retry', async ({ member, phrase, vertex }) => {
  await vertex('quota', 'success')
  const failed = await beginFor(member, phrase, 'comic')
  expect((await member.post(`ai/artworks/${failed.id}`)).status()).toBe(502)
  expect(await member.gateway.artworks.usage('comic')).toMatchObject({ daily: 0 })

  const retried = await beginFor(member, phrase, 'comic')
  const answer = await (await member.post(`ai/artworks/${retried.id}`)).json()
  expect(answer.candidates[0].content.parts[0].inlineData.mimeType).toBe('image/png')
})

test('passes a refused comic through without a picture', async ({ member, phrase, vertex }) => {
  await vertex('refusal')
  const { id } = await beginFor(member, phrase, 'comic')
  const answer = await (await member.post(`ai/artworks/${id}`)).json()
  expect(answer.candidates[0].content.parts).toEqual([{ text: '無法產生這張圖片' }])
})

test('holds a slow comic until Vertex answers', async ({ member, phrase, vertex }) => {
  await vertex('slow')
  const { id } = await beginFor(member, phrase, 'comic')
  let settled = false
  const answer = member.post(`ai/artworks/${id}`).finally(() => (settled = true))
  await expect.poll(async () => (await member.gateway.artworks.listMine())[0].operation).toBe('claimed')
  expect(settled).toBe(false)
  await vertex('success')
  expect((await answer).status()).toBe(200)
})

test('checks a video until it is done', async ({ member, phrase, vertex }) => {
  await vertex('success', 'slow', 'success')
  const { id } = await beginFor(member, phrase, 'video')
  expect(await (await member.post(`ai/artworks/${id}`)).json()).toEqual({ started: true })
  const check = async () => (await member.post(`ai/artworks/${id}/check`)).json()
  expect(await check()).toMatchObject({ done: false })
  expect(await check()).toMatchObject({ done: true, response: { videos: [{ mimeType: 'video/webm' }] } })
})
