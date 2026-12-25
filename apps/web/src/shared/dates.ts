export interface Month {
  year: number
  month: number
}

const pad = (value: number, length = 2) => String(value).padStart(length, '0')

export const daysInMonth = ({ year, month }: Month) => new Date(year, month, 0).getDate()

export const firstWeekday = ({ year, month }: Month) => new Date(year, month - 1, 1).getDay()

export const monthKey = ({ year, month }: Month) => `${pad(year, 4)}-${pad(month)}`

export const isoDate = (month: Month, day: number) => `${monthKey(month)}-${pad(day)}`

export const monthOf = (date: Date): Month => ({ year: date.getFullYear(), month: date.getMonth() + 1 })

export function today() {
  const now = new Date()
  return isoDate(monthOf(now), now.getDate())
}

export const shiftMonth = ({ year, month }: Month, by: number): Month => monthOf(new Date(year, month - 1 + by, 1))

export const monthLabel = ({ year, month }: Month) => `${year}年${month}月`

export const dateLabel = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('zh-TW', { month: 'long', day: 'numeric', weekday: 'long' })

export const localDate = (timestamp: string) => new Date(timestamp).toLocaleDateString('zh-TW')

export const localTime = (timestamp: string) => new Date(timestamp).toLocaleString('zh-TW')
