import { hashOf } from '../motifs/seed'

export type CoverKind = 'sea' | 'flight' | 'forest' | 'house' | 'road' | 'night'

const WORDS: [CoverKind, RegExp][] = [
  ['sea', /[海魚浪潮船島鯨溺]|河|湖|游泳|水底|沙灘|ocean|\bsea\b|swim|fish/gi],
  ['flight', /[飛翅鳥]|羽毛|飄浮|漂浮|墜落|雲|\bfl(y|ying|ew|ight)\b|bird|wing/gi],
  ['forest', /[森樹葉鹿林]|草原|花園|\bforest|\btrees?\b|leaf|leaves/gi],
  ['house', /[家屋門窗]|房間|房子|學校|教室|圖書館|樓梯|廚房|house|room|door|school/gi],
  ['road', /[路橋車]|走廊|旅行|街|road|street|train|\bcar\b/gi],
  ['night', /[夜星]|月亮|月光|宇宙|night|\bstars?\b|moon/gi],
]

export function coverOf({ title, content, id }: { title: string; content: string; id: string }): CoverKind {
  const text = `${title} ${title} ${content}`
  let best: CoverKind | null = null
  let most = 0
  for (const [kind, words] of WORDS) {
    const count = text.match(words)?.length ?? 0
    if (count > most) [best, most] = [kind, count]
  }
  return best ?? WORDS[Math.abs(hashOf(id)) % WORDS.length][0]
}
