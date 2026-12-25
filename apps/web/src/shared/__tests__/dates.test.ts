import { expect, it } from 'vitest'
import { daysInMonth, firstWeekday, isoDate, shiftMonth } from '../dates'

it('counts the days of a month', () => {
  expect(daysInMonth({ year: 2024, month: 2 })).toBe(29)
  expect(daysInMonth({ year: 2026, month: 2 })).toBe(28)
  expect(daysInMonth({ year: 2026, month: 12 })).toBe(31)
})

it('writes dates with leading zeros', () => {
  expect(isoDate({ year: 2026, month: 3 }, 5)).toBe('2026-03-05')
})

it('moves across years', () => {
  expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
  expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 })
})

it('finds the first weekday', () => {
  expect(firstWeekday({ year: 2026, month: 12 })).toBe(2)
})
