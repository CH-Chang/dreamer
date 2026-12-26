import { expect, it } from 'vitest'
import { coverOf } from '../cover-of'

it.each([
  ['海底的圖書館', '鯨魚游過', 'sea'],
  ['羽毛', '我飛過屋頂', 'flight'],
  ['森林列車', '樹上都是葉子', 'forest'],
  ['外婆的房子', '門一直開著', 'house'],
  ['沒有盡頭的路', '', 'road'],
  ['', 'I looked at the stars', 'night'],
])('sees %s as %s', (title, content, kind) => expect(coverOf({ title, content, id: 'a' })).toBe(kind))

it('keeps one cover for a dream without a telling word, and varies them among dreams', () => {
  const plain = (id: string) => coverOf({ title: '考試', content: '', id })
  expect(plain('a')).toBe(plain('a'))
  expect(new Set(Array.from({ length: 30 }, (_, i) => plain(`dream-${i}`))).size).toBeGreaterThan(3)
})
