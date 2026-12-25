import type { CategoryView, DreamView } from '@dreamer/core'
import { expect, it } from 'vitest'
import { parseSearchQuery } from '../parse-query'
import { searchDreams } from '../search-dreams'

const dreams = [
  { id: 'whale', date: '2026-01-10', title: '鯨的歌', description: '海底', tags: ['sea'] },
  { id: 'cloud', date: '2026-02-10', title: '', description: 'Flying HIGH', tags: ['fly', 'sea'] },
] as DreamView[]
const categories = [
  { id: 'sea', name: '海洋' },
  { id: 'fly', name: 'Sky' },
] as CategoryView[]

it.each([
  ['鯨', ['whale']],
  ['high', ['cloud']],
  ['#海洋', ['whale', 'cloud']],
  ['#sky', ['cloud']],
  ['#不存在', []],
  ['since:2026-02', ['cloud']],
  ['to:2026-01', ['whale']],
  ['#海洋 海底', ['whale']],
])('finds %s', (query, ids) => {
  expect(searchDreams(dreams, categories, parseSearchQuery(query)).map(({ id }) => id)).toEqual(ids)
})
