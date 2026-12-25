import type { SqlDriver, SqlRow, SqlStatement } from './driver'

interface D1Statement {
  bind(...values: unknown[]): D1Statement
  all(): Promise<{ results: unknown[] }>
}

export interface D1Client<S extends D1Statement = D1Statement> {
  prepare(sql: string): S
  batch(statements: S[]): Promise<{ results: unknown[] }[]>
}

export function createD1Driver(database: D1Client): SqlDriver {
  const prepare = ({ sql, params }: SqlStatement) => database.prepare(sql).bind(...params)
  return {
    all: async (statement) => (await prepare(statement).all()).results as SqlRow[],
    batch: async (statements) =>
      (await database.batch(statements.map(prepare))).map(({ results }) => results as SqlRow[]),
  }
}
