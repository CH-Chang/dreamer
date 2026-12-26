import type { OmenKey } from '@dreamer/core'
import { omenName } from './names'

const general = [
  '最近一次醒來還記得的夢是什麼？',
  '你有一直重複夢到的地方嗎？',
  '你在夢裡知道自己在作夢嗎？',
  '有沒有一個夢，你希望能再作一次？',
  '你的夢有顏色和聲音嗎？',
  '夢裡最常出現的人，是認識的人嗎？',
]

const about = [
  (omen: string) => `你夢見${omen}的時候，是什麼感覺？`,
  (omen: string) => `你第一次夢見${omen}是什麼時候？`,
]

const SHOWN = 3

export function topicsFor(omens: OmenKey[], turn: number): string[] {
  const own = about.flatMap((ask) => omens.map((omen) => ask(omenName(omen))))
  const topics = Array.from({ length: Math.max(own.length, general.length) }, (_, index) => [own[index], general[index]])
    .flat()
    .filter(Boolean)
  return Array.from({ length: SHOWN }, (_, index) => topics[(turn * SHOWN + index) % topics.length])
}
