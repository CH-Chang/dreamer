import type { DreamView } from '@dreamer/core'

const FULL_MOON_LENGTH = 72

export function fullness(...texts: string[]) {
  const length = texts.reduce((sum, text) => sum + text.trim().length, 0)
  return length && Math.min(Math.max(length / FULL_MOON_LENGTH, 0.08), 1)
}

export const dayFullness = (dreams: DreamView[]) => fullness(...dreams.map(({ description }) => description))

export function phaseName(fill: number) {
  if (fill === 0) return '新月，墨還是空的'
  if (fill < 0.4) return '一彎眉月'
  if (fill < 0.65) return '半個月亮'
  return fill < 1 ? '快要圓了' : '滿月'
}
