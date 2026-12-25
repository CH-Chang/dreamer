export type SqlValue = string | number | null
export type SqlRow = Record<string, unknown>

export interface SqlStatement {
  sql: string
  params: SqlValue[]
}

export interface SqlDriver {
  all(statement: SqlStatement): Promise<SqlRow[]>
  batch(statements: readonly SqlStatement[]): Promise<SqlRow[][]>
}
