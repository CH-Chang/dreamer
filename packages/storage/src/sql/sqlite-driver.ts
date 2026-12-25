import type { SqlDriver, SqlRow, SqlValue } from './driver'

export interface SqliteClient {
  exec(sql: string): void
  prepare(sql: string): {
    all(...params: SqlValue[]): unknown[]
  }
}

export const createSqliteDriver = (database: SqliteClient): SqlDriver => ({
  all: async ({ sql, params }) => database.prepare(sql).all(...params) as SqlRow[],
  batch: async (statements) => {
    database.exec('BEGIN IMMEDIATE')
    try {
      const answers = statements.map(({ sql, params }) => database.prepare(sql).all(...params) as SqlRow[])
      database.exec('COMMIT')
      return answers
    } catch (error) {
      database.exec('ROLLBACK')
      throw error
    }
  },
})
