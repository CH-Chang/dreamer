import type { OmenKey } from './omens'

export type Likeness = 'strong' | 'clear' | 'some'

// What is compared of a dream, or of all dreams of a person at once.
export interface Traits {
  omens: OmenKey[]
  signs: string
}

export interface DatedTraits extends Traits {
  id: string
  date: string
}

export interface Likely<T> {
  item: T
  score: number
  omens: OmenKey[]
  mine: string
  theirs: string
}

const SIGN_COUNT = 1024
const WORDS = SIGN_COUNT / 32
// Unrelated texts already share this part of their signs, and close ones the other.
const UNRELATED = 0.62
const CLOSE = 0.82
const CONTENT_WEIGHT = 60
const OMEN_WEIGHT = 25
const DATE_WEIGHT = 15
const DATE_REACH_DAYS = 60
const DAY = 86_400_000
const STRONG = 60
const CLEAR = 35
const FINALISTS = 20

const digits = '0123456789abcdef'
const valueOf = new Uint8Array(128)
for (const [value, digit] of [...digits].entries()) valueOf[digit.charCodeAt(0)] = value

// The signs of the numbers alone keep the direction well enough to compare.
export function toSigns(vector: readonly number[]): string {
  let signs = ''
  for (let index = 0; index < SIGN_COUNT; index += 4) {
    let value = 0
    for (let offset = 0; offset < 4; offset++) value = value * 2 + (vector[index + offset] > 0 ? 1 : 0)
    signs += digits[value]
  }
  return signs
}

export function mergeSigns(all: string[]): string {
  if (!all.length) return ''
  const sums = Array.from({ length: SIGN_COUNT }, () => 0)
  for (const signs of all) {
    for (let index = 0; index < SIGN_COUNT; index++) {
      sums[index] += (valueOf[signs.charCodeAt(index >> 2)] >> (3 - (index & 3))) & 1 ? 1 : -1
    }
  }
  return toSigns(sums)
}

function toWords(signs: string): Uint32Array | null {
  if (!signs) return null
  const words = new Uint32Array(WORDS)
  for (let index = 0; index < signs.length; index++) {
    words[index >> 3] = (words[index >> 3] << 4) | valueOf[signs.charCodeAt(index)]
  }
  return words
}

function countDifferent(a: Uint32Array, b: Uint32Array): number {
  let total = 0
  for (let index = 0; index < WORDS; index++) {
    let bits = a[index] ^ b[index]
    bits -= (bits >>> 1) & 0x55555555
    bits = (bits & 0x33333333) + ((bits >>> 2) & 0x33333333)
    total += Math.imul((bits + (bits >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24
  }
  return total
}

const clamp = (value: number) => Math.min(1, Math.max(0, value))

type Weights = Map<OmenKey, number>

// An omen few people dream of says more.
function weigh(people: readonly Traits[]): Weights {
  const counts: Weights = new Map()
  for (const { omens } of people) for (const omen of omens) counts.set(omen, (counts.get(omen) ?? 0) + 1)
  return new Map([...counts].map(([omen, count]) => [omen, Math.log(1 + people.length / count)]))
}

const sum = (omens: OmenKey[], weights: Weights) => omens.reduce((total, omen) => total + (weights.get(omen) ?? 0), 0)

const sharedOf = (a: OmenKey[], b: OmenKey[]) => a.filter((omen) => b.includes(omen))

function compareOmens(a: OmenKey[], b: OmenKey[], weights: Weights): number {
  const shared = sum(sharedOf(a, b), weights)
  return shared && shared / Math.sqrt(sum(a, weights) * sum(b, weights))
}

interface Prepared {
  omens: OmenKey[]
  words: Uint32Array | null
}

const prepare = <T extends Traits>(traits: T) => ({ ...traits, words: toWords(traits.signs) })

// Without both vectors the omens speak for the content.
const compareContent = (a: Prepared, b: Prepared, weights: Weights) =>
  a.words && b.words
    ? clamp((1 - countDifferent(a.words, b.words) / SIGN_COUNT - UNRELATED) / (CLOSE - UNRELATED))
    : compareOmens(a.omens, b.omens, weights)

const compareDates = (a: number, b: number) => clamp(1 - Math.abs(a - b) / DAY / DATE_REACH_DAYS)

export const toLikeness = (score: number): Likeness => (score >= STRONG ? 'strong' : score >= CLEAR ? 'clear' : 'some')

// The people worth a look at each of their dreams.
export function findFinalists<T extends Traits>(me: Traits, people: readonly T[]): { finalists: T[]; weights: Weights } {
  const weights = weigh([me, ...people])
  const mine = prepare(me)
  const finalists = people
    .map((person) => ({
      person,
      score:
        CONTENT_WEIGHT * compareContent(mine, prepare(person), weights) +
        OMEN_WEIGHT * compareOmens(me.omens, person.omens, weights),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, FINALISTS)
    .map(({ person }) => person)
  return { finalists, weights }
}

export function rank<T extends Traits>(
  me: Traits,
  myDreams: readonly DatedTraits[],
  people: readonly { item: T; dreams: readonly DatedTraits[] }[],
  weights: Weights,
): Likely<T>[] {
  const prepareDream = (dream: DatedTraits) => ({ ...prepare(dream), time: Date.parse(dream.date) })
  const own = myDreams.map(prepareDream)
  return people
    .flatMap(({ item, dreams }) => {
      let best = { content: 0, score: -1, mine: '', theirs: '' }
      for (const dream of dreams.map(prepareDream)) {
        for (const other of own) {
          const content = compareContent(other, dream, weights)
          const score = CONTENT_WEIGHT * content + DATE_WEIGHT * compareDates(other.time, dream.time)
          if (score > best.score) best = { content, score, mine: other.id, theirs: dream.id }
        }
      }
      const shared = sharedOf(me.omens, item.omens)
      if (!best.content && !shared.length) return []
      return [
        {
          item,
          score: best.score + OMEN_WEIGHT * compareOmens(me.omens, item.omens, weights),
          omens: shared.sort((a, b) => (weights.get(b) ?? 0) - (weights.get(a) ?? 0)),
          mine: best.mine,
          theirs: best.theirs,
        },
      ]
    })
    .sort((a, b) => b.score - a.score)
}
