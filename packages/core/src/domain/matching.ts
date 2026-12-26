import type { Gender } from './entities'

export const DAILY_SUGGESTIONS = 10
export const DAILY_INVITATIONS = 20
export const MIN_MATCH_AGE = 18
export const MAX_MATCH_AGE = 120
export const MIN_MATCH_DREAMS = 3
export const MAX_OPEN_MATCHES = 10
// Exchanges that open the second, third and last stage.
export const MATCH_STAGES = [5, 15, 30] as const

export const GENDERS: Gender[] = ['female', 'male', 'nonbinary', 'private']
export const EVERYWHERE = '*'

const EVERYONE = '*'
const LAST_BAND = 70

export type Wish = 'friends' | 'romance'
export type Wishes = Record<Wish, Gender[] | null>

const wishes: Wish[] = ['friends', 'romance']

// One entry per wish and gender to meet, such as friends/female/male for a woman who wants to meet men as friends.
export const toFits = (gender: Gender, wanted: Wishes): string[] =>
  wishes.flatMap((wish) => {
    const genders = wanted[wish]
    return genders ? (genders.length ? genders : [EVERYONE]).map((other) => `${wish}/${gender}/${other}`) : []
  })

export function toWishes(fits: string[]): Wishes {
  const read = (wish: Wish) => {
    const genders = fits.map((fit) => fit.split('/')).filter(([name]) => name === wish)
    return genders.length ? genders.flatMap(([, , other]) => (other === EVERYONE ? [] : [other as Gender])) : null
  }
  return { friends: read('friends'), romance: read('romance') }
}

// What the entries of someone else must have one of, so that both want to meet each other for the same reason.
export const toCounterparts = (gender: Gender, wanted: Wishes): string[] =>
  wishes.flatMap((wish) => {
    const genders = wanted[wish]
    if (!genders) return []
    return (genders.length ? genders : GENDERS).flatMap((other) => [
      `${wish}/${other}/${gender}`,
      `${wish}/${other}/${EVERYONE}`,
    ])
  })

// The birthday may still be ahead, so this never makes anyone older than they are.
export const ageIn = (year: number, birthYear: number) => year - birthYear - 1

export function toAgeBand(age: number): string {
  if (age >= LAST_BAND) return `${LAST_BAND} 歲以上`
  const start = Math.floor(age / 5) * 5
  return `${Math.max(start, MIN_MATCH_AGE)} 到 ${start + 4} 歲`
}

export const stageOf = (exchanges: number) => (1 + MATCH_STAGES.filter((needed) => exchanges >= needed).length) as 1 | 2 | 3 | 4

const MOODS = '月下 霧中 雲端 深海 雪夜 晨光 星河 雨後 林間 風裡 遠方 夜半 湖心 山巔 秋日 春夜 潮間 沙洲 黃昏 破曉 極光 谷底 雲海 窗邊'.split(' ')
const BEINGS = '鯨 狐 鹿 鶴 貓頭鷹 水母 螢火蟲 白兔 燕子 海龜 刺蝟 松鼠 蝴蝶 飛魚 小熊 貝殼 蒲公英 銀杏 蘆葦 紙船 風鈴 燈塔 石獅 羊羔'.split(' ')

const hash = (text: string) => {
  let value = 2166136261
  for (let index = 0; index < text.length; index++) value = Math.imul(value ^ text.charCodeAt(index), 16777619)
  return value >>> 0
}

export function aliasOf(seed: string): string {
  const value = hash(seed)
  return `${MOODS[value % MOODS.length]}的${BEINGS[Math.floor(value / MOODS.length) % BEINGS.length]}`
}

const HIDDEN = '…'
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const REVEALING = [
  /[\w.+-]+\s?[@＠]\s?[\w-]+(\.[\w-]+)+/g,
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s\u3000-\u9fff\uff00-\uffef]+/gi,
  /(?<![\w-])([a-z0-9-]+\.)+[a-z]{2,}(?![\w-])([/?#:][^\s\u3000-\u9fff\uff00-\uffef]*)?/gi,
  /[@＠]\s?[\w.]+/g,
]

// Takes out what leads to a person: links, email addresses, mentions and the given names.
export function toAnonymousText(text: string, names: string[]): string {
  const known = names.filter((name) => name.trim().length > 1).map((name) => new RegExp(escape(name.trim()), 'gi'))
  return [...REVEALING, ...known].reduce((result, pattern) => result.replace(pattern, HIDDEN), text)
}
