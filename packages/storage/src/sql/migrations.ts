import type { Entities, EntityName } from '@dreamer/core'
import { uniqueRules } from '../unique'
import type { SqlDriver } from './driver'
import { columnsOf, type ColumnType } from './schema'

const sqlTypes: Record<ColumnType, string> = {
  text: 'TEXT NOT NULL',
  nullableText: 'TEXT',
  number: 'REAL NOT NULL',
  boolean: 'INTEGER NOT NULL',
  json: 'TEXT NOT NULL',
}

const indexes: { [K in EntityName]?: (keyof Entities[K])[][] } = {
  users: [['avatar_url']],
  identities: [['user_id']],
  dreams: [['user_id', 'date'], ['visibility', 'created_at', 'id'], ['user_id', 'visibility', 'created_at', 'id']],
  categories: [['user_id']],
  artworks: [['dream_id'], ['user_id', 'kind', 'created_at'], ['url']],
  comments: [['dream_id'], ['user_id']],
  editLogs: [['dream_id']],
  ties: [
    ['user_id', 'follows', 'followed_at', 'id'],
    ['other_id', 'follows', 'followed_at', 'id'],
    ['user_id', 'follows', 'followed_by', 'followed_at', 'id'],
    ['user_id', 'is_hidden', 'hidden_at', 'id'],
  ],
  conversations: [
    ['user_id', 'box', 'last_at', 'id'],
    ['user_id', 'box', 'unread'],
  ],
  messages: [['thread_id', 'created_at', 'id'], ['user_id', 'client_id'], ['url']],
  reports: [['created_at', 'id'], ['user_id']],
  matchProfiles: [['seen_on', 'id']],
  matchTraits: [['user_id']],
  matches: [
    ['user_id', 'state', 'last_at', 'id'],
    ['other_id', 'state'],
    ['code', 'user_id'],
  ],
  passkeys: [['user_id']],
}

// Columns that a later migration adds to a table.
const added: { [K in EntityName]?: (keyof Entities[K])[] } = { messages: ['once', 'opened_at', 'opened_by'] }

const createIndex = (table: string, fields: readonly string[], type = 'INDEX') =>
  `CREATE ${type} IF NOT EXISTS "${table}_${fields.join('_')}" ON "${table}" (${fields.map((field) => `"${field}"`).join(', ')})`

const createTables = (tables: EntityName[], extra: string[] = []) => [
  ...tables.map((table) => {
    const later: readonly string[] = added[table] ?? []
    const definitions = Object.entries(columnsOf(table))
      .filter(([name]) => !later.includes(name))
      .map(([name, type]) => `"${name}" ${sqlTypes[type]}${name === 'id' ? ' PRIMARY KEY' : ''}`)
    return `CREATE TABLE IF NOT EXISTS "${table}" (${definitions.join(', ')})`
  }),
  ...extra,
  ...uniqueRules
    .filter(({ collection }) => tables.includes(collection))
    .map(({ collection, fields }) => createIndex(collection, fields, 'UNIQUE INDEX')),
  ...tables.flatMap((table) => (indexes[table] ?? []).map((fields) => createIndex(table, fields))),
]

const initial = createTables(
  ['users', 'identities', 'dreams', 'categories', 'artworks', 'comments', 'editLogs', 'rateLimits', 'settings'],
  ['CREATE TABLE IF NOT EXISTS "nonces" ("id" TEXT NOT NULL PRIMARY KEY, "expires_at" REAL NOT NULL)'],
)

const seedCounters = (format: string, unit: string) => `INSERT INTO "counters" ("id", "count", "expires_at")
SELECT "kind" || ':' || "user_id" || ':' || strftime('${format}', "created_at", '+8 hours'), COUNT(*),
  MIN(strftime('%s', "created_at", '+8 hours', 'start of ${unit}', '+1 ${unit}', '-8 hours')) * 1000
FROM "artworks"
WHERE "mode" = 'system' AND "operation" <> ''
  AND strftime('${format}', "created_at", '+8 hours') = strftime('${format}', 'now', '+8 hours')
GROUP BY 1`

// Live databases have applied these, so a change to the schema is always a new migration.
export const migrations: Record<string, readonly string[]> = {
  '0001_init': initial,
  '0002_counters': [
    'CREATE TABLE "counters" ("id" TEXT NOT NULL PRIMARY KEY, "count" INTEGER NOT NULL, "expires_at" INTEGER NOT NULL) WITHOUT ROWID',
    'CREATE INDEX "counters_expires_at" ON "counters" ("expires_at")',
    seedCounters('%Y-%m-%d', 'day'),
    seedCounters('%Y-%m', 'month'),
  ],
  '0003_social': createTables(['ties', 'conversations', 'messages', 'reports']),
  '0004_matching': [
    ...createTables(['matchProfiles', 'matchTraits', 'matchLists', 'matches']),
    createIndex('reports', ['reported_id']),
  ],
  '0005_security': createTables(['securities', 'passkeys']),
  '0006_view_once': [
    `ALTER TABLE "messages" ADD COLUMN "once" ${sqlTypes.boolean} DEFAULT 0`,
    `ALTER TABLE "messages" ADD COLUMN "opened_at" ${sqlTypes.text} DEFAULT ''`,
    `ALTER TABLE "messages" ADD COLUMN "opened_by" ${sqlTypes.text} DEFAULT ''`,
    createIndex('messages', ['user_id', 'once', 'url']),
  ],
}

export async function migrate(driver: SqlDriver) {
  await driver.batch([{ sql: 'CREATE TABLE IF NOT EXISTS "migrations" ("name" TEXT NOT NULL PRIMARY KEY)', params: [] }])
  const applied = new Set((await driver.all({ sql: 'SELECT "name" FROM "migrations"', params: [] })).map(({ name }) => name))
  for (const [name, statements] of Object.entries(migrations)) {
    if (applied.has(name)) continue
    await driver.batch([
      ...statements.map((sql) => ({ sql, params: [] })),
      { sql: 'INSERT INTO "migrations" ("name") VALUES (?)', params: [name] },
    ])
  }
}
