import type { Entities, EntityName } from '@dreamer/core'
import { uniqueRules } from '../unique'
import type { SqlDriver } from './driver'
import { columnsOf, schema, type ColumnType } from './schema'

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
}

const createIndex = (table: string, fields: readonly string[], type = 'INDEX') =>
  `CREATE ${type} IF NOT EXISTS "${table}_${fields.join('_')}" ON "${table}" (${fields.map((field) => `"${field}"`).join(', ')})`

const initial = [
  ...(Object.keys(schema) as EntityName[]).map((table) => {
    const definitions = Object.entries(columnsOf(table)).map(
      ([name, type]) => `"${name}" ${sqlTypes[type]}${name === 'id' ? ' PRIMARY KEY' : ''}`,
    )
    return `CREATE TABLE IF NOT EXISTS "${table}" (${definitions.join(', ')})`
  }),
  'CREATE TABLE IF NOT EXISTS "nonces" ("id" TEXT NOT NULL PRIMARY KEY, "expires_at" REAL NOT NULL)',
  ...uniqueRules.map(({ collection, fields }) => createIndex(collection, fields, 'UNIQUE INDEX')),
  ...Object.entries(indexes).flatMap(([table, lists]) => lists.map((fields) => createIndex(table, fields))),
]

export const migrations: Record<string, readonly string[]> = { '0001_init': initial }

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
