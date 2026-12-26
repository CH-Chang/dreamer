import type { Query } from '@dreamer/core'

type Scalar = string | number

const compare = <T extends Scalar | null>(a: T, b: T) => {
  if (a === b) return 0
  if (a === null) return -1
  if (b === null) return 1
  return a < b ? -1 : 1
}

export function runQuery<T extends { id: string }>(rows: Iterable<T>, query: Query<T> = {}): T[] {
  const { where = {}, range = [], overlaps = {}, without, orderBy, after, limit } = query
  const conditions = Object.entries(where).filter(([, expected]) => expected !== undefined)
  const ranges = [range].flat()
  const lists = Object.entries(overlaps) as [string, readonly string[]][]
  const isWithin = (value: Scalar | null, { from, to }: (typeof ranges)[number]) => {
    if (value === null) return false
    const convert = typeof value === 'number' ? Number : String
    return (from === undefined || value >= convert(from)) && (to === undefined || value <= convert(to))
  }
  const read = (row: T, field: string) => (row as Record<string, Scalar | null>)[field]

  let result = [...rows].filter((row) => {
    if (
      !conditions.every(([field, expected]) =>
        Array.isArray(expected) ? expected.includes(read(row, field)) : read(row, field) === expected,
      )
    ) {
      return false
    }
    if (without?.values.includes(String(read(row, without.field)))) return false
    if (!lists.every(([field, values]) => (row as unknown as Record<string, string[]>)[field].some((value) => values.includes(value)))) {
      return false
    }
    return ranges.every((bounds) => isWithin(read(row, bounds.field), bounds))
  })

  if (orderBy) {
    const sign = orderBy.direction === 'asc' ? 1 : -1
    const order = (row: T, value: Scalar | null, rowKey: string) =>
      sign * (compare(read(row, orderBy.field), value) || compare(row.id, rowKey))
    if (after) result = result.filter((row) => order(row, after.value, after.key) > 0)
    result.sort((a, b) => order(a, read(b, orderBy.field), b.id))
  }
  return limit === undefined ? result : result.slice(0, limit)
}
