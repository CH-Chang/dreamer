import { phaseOf } from '../../shared/engraving'

const FULL_MOON_LENGTH = 72

export function fullness(text: string) {
  const length = text.trim().length
  return length && Math.min(Math.max(length / FULL_MOON_LENGTH, 0.08), 1)
}

export function writtenPhase(fill: number) {
  if (fill === 0) return '新月，墨還是空的'
  if (fill < 0.4) return '一彎眉月'
  if (fill < 0.65) return '半個月亮'
  return fill < 1 ? '快要圓了' : '滿月'
}

const noonOf = (date: string) => new Date(`${date}T12:00:00`)

export const phaseOn = (date: string) => phaseOf(noonOf(date))

const lunarFormat = new Intl.DateTimeFormat('zh-TW-u-ca-chinese', { month: 'long', day: 'numeric' })
const tens = ['初', '十', '廿', '三']
const digits = ['一', '二', '三', '四', '五', '六', '七', '八', '九']
const roundDays: Record<number, string> = { 10: '初十', 20: '二十', 30: '三十' }

export function lunarDate(date: string) {
  const parts = lunarFormat.formatToParts(noonOf(date))
  const valueOf = (wanted: string) => parts.find(({ type }) => type === wanted)?.value ?? ''
  const month = valueOf('month').replace('冬月', '十一月').replace('臘月', '十二月')
  const day = parseInt(valueOf('day'), 10)
  return `農曆${month}${day ? (roundDays[day] ?? tens[Math.floor(day / 10)] + digits[(day % 10) - 1]) : valueOf('day')}`
}
