import { describe, expect, it } from 'vitest'
import { aliasOf, findOmens, toAgeBand, toAnonymousText, toFits, toWishes, type OmenKey } from '../src'
import { findFinalists, mergeSigns, rank, toSigns } from '../src/domain/likeness'

const vector = (seed: number, noise = 0) =>
  Array.from({ length: 1024 }, (_, index) => Math.sin(seed * (index + 1) * 1.7) + noise * Math.cos(index * 3.1))

const person = (id: string, signs: string, omens: OmenKey[] = [], date = '2026-08-01') => ({ id, signs, omens, date })

type Person = ReturnType<typeof person>

function rankAll(me: Person, people: Person[]) {
  const { finalists, weights } = findFinalists(me, people)
  return rank(me, [me], finalists.map((item) => ({ item, dreams: [item] })), weights)
}

describe('likeness', () => {
  it('prefers the same content, then rare omens, then close dates', () => {
    const me = person('me', toSigns(vector(1)), ['sea', 'teeth'])
    const ranked = rankAll(me, [
      person('far', toSigns(vector(5)), ['sea']),
      person('close', toSigns(vector(1, 0.2))),
      person('rare', toSigns(vector(9)), ['teeth']),
      person('sea', toSigns(vector(11)), ['sea']),
      person('late', toSigns(vector(1, 0.2)), [], '2025-01-01'),
    ])
    expect(ranked.map(({ item }) => item.id).slice(0, 3)).toEqual(['close', 'late', 'rare'])
  })

  it('compares by omens where a vector is missing, and drops people without anything alike', () => {
    const me = person('me', toSigns(vector(1)), ['sea', 'teeth'])
    const ranked = rankAll(me, [person('same', '', ['sea', 'teeth']), person('none', '', ['fire'])])
    expect(ranked).toMatchObject([{ item: { id: 'same' }, omens: ['sea', 'teeth'], mine: 'me', theirs: 'same' }])
  })

  it('keeps signs in 256 digits', () => {
    expect(toSigns([1, -1, 0, 1, ...vector(2).slice(4)])).toMatch(/^9[0-9a-f]{255}$/)
    const signs = toSigns(vector(3))
    expect(mergeSigns([signs, signs, toSigns(vector(4))])).toBe(signs)
    expect(mergeSigns([])).toBe('')
  })
})

it('finds omens in Chinese and English', () => {
  expect(findOmens('我在海邊飛起來，牙齒掉了')).toEqual(['sea', 'flying', 'teeth'])
  expect(findOmens('A dog, chased by my cat.')).toEqual(['chase', 'cat', 'dog'])
  expect(findOmens('catalogue')).toEqual([])
})

it('removes what leads to a person and nothing else', () => {
  const hide = (text: string) => toAnonymousText(text, ['moon_1', '小夜', '夜'])
  expect(hide('寫信到 a.b@mail.com 或 https://a.example/x?y=1，再見')).toBe('寫信到 … 或 …，再見')
  expect(hide('看www.site.tw/abc吧，＠Moon_1 是小夜')).toBe('看…吧，… 是…')
  expect(hide('加我 MOON_1，t.me/moon')).toBe('加我 …，…')
  expect(hide('夜裡 3.5 公里的海，走了 10:30 分')).toBe('夜裡 3.5 公里的海，走了 10:30 分')
})

it('shows ages in bands of five years', () => {
  const bands = ['18 到 19 歲', '18 到 19 歲', '20 到 24 歲', '25 到 29 歲', '65 到 69 歲', '70 歲以上', '70 歲以上']
  expect([18, 19, 20, 27, 69, 70, 99].map(toAgeBand)).toEqual(bands)
})

it('reads the wishes back from what is stored', () => {
  for (const wishes of [
    { friends: [], romance: null },
    { friends: null, romance: ['female' as const, 'male' as const] },
    { friends: ['nonbinary' as const], romance: [] },
  ]) {
    expect(toWishes(toFits('female', wishes))).toEqual(wishes)
  }
})

it('gives one alias to one seed, and many to many', () => {
  expect(aliasOf('a')).toBe(aliasOf('a'))
  expect(new Set(Array.from({ length: 50 }, (_, index) => aliasOf(`seed-${index}`))).size).toBeGreaterThan(40)
})
