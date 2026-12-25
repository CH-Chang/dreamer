import type { NonceGuard } from '@dreamer/core'
import type { SqlDriver } from './driver'

const purgeInterval = 60_000

export function createSqlNonceGuard(driver: SqlDriver): NonceGuard {
  let nextPurge = 0

  return async (nonce, expiresAt) => {
    const now = Date.now()
    if (now >= nextPurge) {
      nextPurge = now + purgeInterval
      await driver.batch([{ sql: 'DELETE FROM "nonces" WHERE "expires_at" < ?', params: [now] }])
    }
    const claimed = await driver.all({
      sql: 'INSERT INTO "nonces" ("id", "expires_at") VALUES (?, ?) ON CONFLICT DO NOTHING RETURNING "id"',
      params: [nonce, expiresAt],
    })
    return claimed.length === 1
  }
}
