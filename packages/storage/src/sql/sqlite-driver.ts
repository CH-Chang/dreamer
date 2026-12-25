import type { SqlDriver, SqlRow, SqlValue } from './driver'

export interface SqliteClient {
  exec(sql: string): void
  prepare(sql: string): {
    all(...params: SqlValue[]): unknown[]
    run(...params: SqlValue[]): unknown
  }
}

export const createSqliteDriver = (database: SqliteClient): SqlDriver => ({
  all: async ({ sql, params }) => database.prepare(sql).all(...params) as SqlRow[],
  batch: async (statements) => {
    database.exec('BEGIN IMMEDIATE')
    try {
      for (const { sql, params } of statements) database.prepare(sql).run(...params)
      database.exec('COMMIT')
    } catch (error) {
      database.exec('ROLLBACK')
      throw error
    }
  },
})
