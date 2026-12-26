import type { Counters } from '@dreamer/core'

const purgeInterval = 60_000

export function createMemoryCounters(): Counters {
  const rows = new Map<string, { count: number; expiresAt: number }>()
  let nextPurge = 0
  const countOf = (id: string) => rows.get(id)?.count ?? 0

  return {
    async take(...slots) {
      const now = Date.now()
      if (now >= nextPurge) {
        nextPurge = now + purgeInterval
        for (const [id, { expiresAt }] of rows) if (expiresAt < now) rows.delete(id)
      }
      if (slots.some(({ id, limit, amount = 1 }) => countOf(id) + amount > limit)) return false
      for (const { id, expiresAt, amount = 1 } of slots) {
        rows.set(id, { count: countOf(id) + amount, expiresAt: rows.get(id)?.expiresAt ?? expiresAt })
      }
      return true
    },

    async giveBack(...ids) {
      for (const id of ids) {
        const row = rows.get(id)
        if (row?.count) row.count--
      }
    },

    read: async (...ids) => new Map(ids.map((id) => [id, countOf(id)])),
  }
}
