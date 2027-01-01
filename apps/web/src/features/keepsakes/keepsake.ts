import { findOmens, type DreamView, type OmenKey } from '@dreamer/core'
import { hashOf, seeded } from '../../shared/motifs/seed'
import { catalog, partnerThings, type Keepsake } from './catalog'

// A dream with any of these may hurt, so it receives nothing.
const heavyOmens: OmenKey[] = [
  'falling', 'chase', 'teeth', 'fire', 'departed', 'ghost', 'monster', 'death', 'baby', 'apocalypse',
]
const heavyWords =
  /溺|淹|洪水|自殺|自杀|自殘|自残|輕生|轻生|流血|鮮血|鲜血|強暴|强暴|性侵|家暴|流產|流产|醫院|医院|癌|車禍|车祸|咬我|drown|suicid|self-harm|\brap(e|ed|ist)\b|blood|abus|miscarr|hospital|cancer/i

const drawFor = (dreamId: string, { id }: Keepsake) => seeded(hashOf(`${dreamId} ${id}`))()

// Happens on this device only. Every thing draws its own number, so a new one leaves most dreams as they were.
export function keepsakeFor(
  { id, title, description }: Pick<DreamView, 'id' | 'title' | 'description'>,
  things: Keepsake[] = [...catalog, ...partnerThings],
): Keepsake | null {
  const text = `${title}\n${description}`
  const omens = findOmens(text)
  if (heavyWords.test(text) || omens.some((omen) => heavyOmens.includes(omen))) return null
  let best: Keepsake | null = null
  for (const thing of things) {
    if (omens.includes(thing.omen) && (!best || drawFor(id, thing) > drawFor(id, best))) best = thing
  }
  return best
}
