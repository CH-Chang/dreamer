import type { Visibility } from '@dreamer/core'
import type { APIRequestContext } from '@playwright/test'
import { expect, test } from '../fixtures'
import { scriptGoogle, uploadToDrive } from '../google'
import type { Member } from '../member'

const addPicture = async (
  request: APIRequestContext,
  { name, gateway }: Member,
  description: string,
  visibility: Visibility,
  file?: { mimeType?: string; shared?: boolean },
) => {
  const dream = await gateway.dreams.create({ date: '2026-12-01', description, visibility })
  const artwork = await gateway.artworks.begin({ dreamId: dream.id, kind: 'comic', mode: 'system', withCharacter: false })
  const fileId = await uploadToDrive(request, name, file)
  await gateway.artworks.finish(artwork.id, `drive://${fileId}`)
  return fileId
}

test('shows a picture on a public dream to everyone', async ({ request, member, phrase }) => {
  const id = await addPicture(request, member, phrase, 'public')
  const response = await request.get(`/api/media/${id}`)
  expect(response.status()).toBe(200)
  expect(response.headers()).toMatchObject({
    'content-type': 'image/png',
    'x-content-type-options': 'nosniff',
    'cache-control': expect.stringContaining('private'),
  })
})

test('shows a picture on a private dream to its owner only', async ({ request, member, newMember, phrase }) => {
  const id = await addPicture(request, member, phrase, 'private')
  expect((await member.get(`media/${id}`)).status()).toBe(200)
  expect((await (await newMember()).get(`media/${id}`)).status()).toBe(404)
  expect((await request.get(`/api/media/${id}`)).status()).toBe(404)
})

test('refuses files that are unlinked, unshared or not media', async ({ request, member, phrase }) => {
  const statusOf = async (id: string) => (await member.get(`media/${id}`)).status()
  expect(await statusOf(await uploadToDrive(request, member.name))).toBe(404)
  expect(await statusOf(await addPicture(request, member, phrase, 'private', { shared: false }))).toBe(404)
  expect(await statusOf(await addPicture(request, member, phrase, 'private', { mimeType: 'image/svg+xml' }))).toBe(415)
})

test('explains a Drive failure and recovers', async ({ request, member, phrase }) => {
  const id = await addPicture(request, member, phrase, 'private')
  await scriptGoogle(request, id, ['quota', 'success'])
  const failed = await member.get(`media/${id}`)
  expect(failed.status()).toBe(502)
  expect(await failed.json()).toEqual({ message: '無法讀取媒體，請稍後再試' })
  expect((await member.get(`media/${id}`)).status()).toBe(200)
})
