import { expect, test } from '../fixtures'
import type { Member } from '../member'

const date = '2026-12-01'

const isInFeed = async ({ gateway }: Member, id: string) => {
  let cursor: string | null | undefined
  do {
    const { items, nextCursor } = await gateway.dreams.feed(cursor)
    if (items.some((dream) => dream.id === id)) return true
    cursor = nextCursor
  } while (cursor)
  return false
}

test('hides a private dream and everything on it from others', async ({ request, member, newMember, phrase }) => {
  const other = await newMember()
  const { id } = await member.gateway.dreams.create({ date, description: phrase, visibility: 'private' })
  await member.gateway.comments.create({ target_type: 'dream', target_id: id, content: phrase })

  const { dreams, comments, artworks } = other.gateway
  for (const attempt of [
    () => dreams.get(id),
    () => dreams.update(id, { description: '改寫' }),
    () => dreams.delete(id),
    () => dreams.history(id),
    () => comments.list(id),
    () => comments.create({ target_type: 'dream', target_id: id, content: '偷看' }),
    () => artworks.list(id),
    () => artworks.begin({ dreamId: id, kind: 'comic', mode: 'system', withCharacter: false }),
  ]) {
    await expect(attempt()).rejects.toThrow('404')
  }
  expect(await dreams.listAll()).toEqual([])
  expect(await isInFeed(other, id)).toBe(false)
  expect((await request.post('/api/dreams/get', { data: [id] })).status()).toBe(404)
  expect(await member.gateway.dreams.get(id)).toMatchObject({ description: phrase })
})

test('lets others read and answer a public dream but not change it', async ({ request, member, newMember, phrase }) => {
  const other = await newMember()
  const { id } = await member.gateway.dreams.create({ date, description: phrase, visibility: 'public' })

  expect((await request.post('/api/dreams/get', { data: [id] })).status()).toBe(200)
  expect(await isInFeed(other, id)).toBe(true)
  await expect(other.gateway.dreams.update(id, { title: '改名' })).rejects.toThrow('403')
  await expect(other.gateway.dreams.delete(id)).rejects.toThrow('403')

  const comment = await other.gateway.comments.create({ target_type: 'dream', target_id: id, content: '好美的夢' })
  await expect(member.gateway.comments.update(comment.id, '改寫')).rejects.toThrow('403')
  await member.gateway.comments.delete(comment.id)
  expect(await other.gateway.comments.list(id)).toEqual([])
})

test('asks an anonymous visitor to log in before writing', async ({ request, phrase }) => {
  const response = await request.post('/api/dreams/create', { data: [{ date, description: phrase }] })
  expect(response.status()).toBe(401)
})

test('keeps several dreams on one day apart', async ({ member: { gateway }, phrase }) => {
  const night = await gateway.dreams.create({ date, description: `${phrase} 夜裡`, visibility: 'private' })
  const nap = await gateway.dreams.create({ date, description: `${phrase} 午睡`, visibility: 'private' })
  await gateway.dreams.update(nap.id, { title: '午睡的夢' })
  expect((await gateway.dreams.listMonth(2026, 12)).map(({ id, title }) => [id, title])).toEqual([
    [night.id, ''],
    [nap.id, '午睡的夢'],
  ])
  await gateway.dreams.delete(night.id)
  expect((await gateway.dreams.listMonth(2026, 12)).map(({ id }) => id)).toEqual([nap.id])
})
