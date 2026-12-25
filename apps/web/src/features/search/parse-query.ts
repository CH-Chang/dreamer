import { daysInMonth, isoDate } from '../../shared/dates'

export interface SearchQuery {
  tags: string[]
  since: string
  to: string
  text: string
  invalidDates?: string[]
}

export function parseSearchQuery(input: string): SearchQuery {
  const tokens = input.trim().split(/\s+/).filter(Boolean)
  const query: SearchQuery = { tags: [], since: '', to: '', text: '' }
  const textTokens: string[] = []
  const invalidDates: string[] = []

  for (const token of tokens) {
    if (/^[#＃]/.test(token)) {
      const name = token.slice(1)
      if (name) query.tags.push(name)
    } else if (token.startsWith('since:')) {
      query.since = normalizeDate(token.slice(6), 'start')
      if (!query.since) invalidDates.push(token)
    } else if (token.startsWith('to:')) {
      query.to = normalizeDate(token.slice(3), 'end')
      if (!query.to) invalidDates.push(token)
    } else {
      textTokens.push(token)
    }
  }

  query.text = textTokens.join(' ')
  if (invalidDates.length > 0) query.invalidDates = invalidDates
  return query
}

const DATE_PATTERN = /^(\d{4})(?:[-/](\d{1,2})(?:[-/](\d{1,2}))?)?$/

function normalizeDate(value: string, bound: 'start' | 'end'): string {
  const match = DATE_PATTERN.exec(value)
  if (!match) return ''

  const year = Number(match[1])
  const month = Number(match[2] ?? (bound === 'start' ? 1 : 12))
  if (month < 1 || month > 12) return ''

  const lastDay = daysInMonth({ year, month })
  const day = Number(match[3] ?? (bound === 'start' ? 1 : lastDay))
  if (day < 1 || day > lastDay) return ''

  return isoDate({ year, month }, day)
}
