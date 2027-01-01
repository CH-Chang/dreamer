import { operator } from '../legal/operator'
import type { AdCard, AdSource } from './ads'

const card: AdCard = {
  kind: 'card',
  sponsor: '夢貘',
  title: '廣告招募中',
  text: '這一格留給想走進夢裡的品牌。你的故事會和大家的夢排在一起。',
  action: '洽談合作',
  href: `mailto:${operator.email}?subject=${encodeURIComponent('夢貘廣告合作')}`,
}

// One notice is enough, so only the first slot is filled.
const once = (slot: number) => (slot === 0 ? card : null)

export const recruiting: AdSource = { feed: once, explore: once }
