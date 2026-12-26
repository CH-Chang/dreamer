import { describe, expect, it } from 'vitest'
import { lunarDate, writtenPhase } from '../moon-phase'

describe('the moon of a day', () => {
  it('names the lunar date', () => {
    expect(lunarDate('2026-02-17')).toBe('農曆正月初一')
    expect(lunarDate('2026-12-26')).toBe('農曆十一月十八')
  })

  it('fills with what is written', () => {
    expect([0, 0.2, 0.5, 0.8, 1].map(writtenPhase)).toEqual(['新月，墨還是空的', '一彎眉月', '半個月亮', '快要圓了', '滿月'])
  })
})
