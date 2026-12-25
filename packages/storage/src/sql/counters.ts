import type { Counters } from '@dreamer/core'
import type { SqlDriver } from './driver'

const purgeInterval = 60_000

const takeSql = `INSERT INTO "counters" ("id", "count", "expires_at")
SELECT value ->> 'id', 1, value ->> 'expiresAt' FROM json_each(?)
WHERE NOT EXISTS (
  SELECT 1 FROM json_each(?) AS "slot" JOIN "counters" ON "counters"."id" = "slot".value ->> 'id'
  WHERE "counters"."count" >= "slot".value ->> 'limit'
)
ON CONFLICT ("id") DO UPDATE SET "count" = "count" + 1 RETURNING "id"`

export function createSqlCounters(driver: SqlDriver): Counters {
  let nextPurge = 0

  return {
    async take(...slots) {
      const now = Date.now()
      if (now >= nextPurge) {
        nextPurge = now + purgeInterval
        await driver.batch([{ sql: 'DELETE FROM "counters" WHERE "expires_at" < ?', params: [now] }])
      }
      if (slots.some(({ limit }) => limit < 1)) return false
      const wanted = JSON.stringify(slots)
      return (await driver.all({ sql: takeSql, params: [wanted, wanted] })).length > 0
    },

    async giveBack(...ids) {
      const sql =
        'UPDATE "counters" SET "count" = "count" - 1 WHERE "id" IN (SELECT value FROM json_each(?)) AND "count" > 0'
      await driver.batch([{ sql, params: [JSON.stringify(ids)] }])
    },

    async read(...ids) {
      const sql = 'SELECT "id", "count" FROM "counters" WHERE "id" IN (SELECT value FROM json_each(?))'
      const rows = await driver.all({ sql, params: [JSON.stringify(ids)] })
      return new Map(rows.map(({ id, count }) => [id as string, count as number]))
    },
  }
}
