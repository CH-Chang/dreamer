import {
  changedMeanwhile,
  type Change,
  type Entities,
  type EntityName,
  type Filter,
  type GroupKey,
  type Query,
  type Replacement,
  type Repository,
  type Store,
  type Stored,
} from '@dreamer/core'
import { uniqueRules } from '../unique'
import type { SqlDriver, SqlRow, SqlStatement, SqlValue } from './driver'
import { columnsOf, type ColumnType } from './schema'

const maxParameterLength = 500_000

const quote = (name: string) => `"${name}"`

const encode = (value: unknown, type: ColumnType): SqlValue => {
  if (type === 'json') return JSON.stringify(value)
  if (type === 'boolean') return value ? 1 : 0
  return (value ?? null) as SqlValue
}

const decode = (value: unknown, type: ColumnType): unknown => {
  if (type === 'json') return JSON.parse(value as string)
  if (type === 'boolean') return Boolean(value)
  return value
}

export const toSqlRow = (table: EntityName, entity: object): Record<string, SqlValue> =>
  Object.fromEntries(
    Object.entries(columnsOf(table)).map(([field, type]) => [field, encode((entity as SqlRow)[field], type)]),
  )

const whereClause = (conditions: string[]) => (conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '')

class SqlRepository<K extends EntityName> implements Repository<Entities[K]> {
  constructor(
    private readonly driver: SqlDriver,
    private readonly table: K,
  ) {}

  async get(key: string) {
    const sql = `SELECT * FROM ${quote(this.table)} WHERE "id" = ?`
    const [row] = await this.driver.all({ sql, params: [key] })
    return row ? this.toEntity(row) : null
  }

  async find({ orderBy, after, limit, ...filter }: Query<Entities[K]> = {}) {
    const matching = this.match(filter)
    if (!matching) return []
    const { conditions, params } = matching

    let order = ''
    if (orderBy) {
      this.columnType(orderBy.field)
      const columns = [quote(orderBy.field), '"id"']
      const ascending = orderBy.direction === 'asc'
      if (after) {
        params.push(after.value, after.key)
        conditions.push(`(${columns.join(', ')}) ${ascending ? '>' : '<'} (?, ?)`)
      }
      order = ` ORDER BY ${columns.map((column) => `${column} ${ascending ? 'ASC' : 'DESC'}`).join(', ')}`
    }

    let sql = `SELECT * FROM ${quote(this.table)}${whereClause(conditions)}${order}`
    if (limit !== undefined) {
      params.push(limit)
      sql += ' LIMIT ?'
    }
    return (await this.driver.all({ sql, params })).map((row) => this.toEntity(row))
  }

  async keys(filter: Filter<Entities[K]> = {}) {
    const matching = this.match(filter)
    if (!matching) return []
    const { conditions, params } = matching
    const sql = `SELECT "id" FROM ${quote(this.table)}${whereClause(conditions)}`
    return (await this.driver.all({ sql, params })).map(({ id }) => id as string)
  }

  async count(filter: Filter<Entities[K]> = {}) {
    const matching = this.match(filter)
    if (!matching) return 0
    const { conditions, params } = matching
    const sql = `SELECT COUNT(*) AS "total" FROM ${quote(this.table)}${whereClause(conditions)}`
    const [{ total }] = await this.driver.all({ sql, params })
    return total as number
  }

  async countBy(field: GroupKey<Entities[K]>, filter: Filter<Entities[K]> = {}) {
    const isList = this.columnType(field) === 'json'
    const matching = this.match(filter)
    if (!matching) return new Map<string, number>()
    const { conditions, params } = matching
    const column = quote(field)
    const rows = `(SELECT ${column} FROM ${quote(this.table)}${whereClause(conditions)})`
    const [value, source] = isList ? ['value', `${rows}, json_each(${column})`] : [column, rows]
    const sql = `SELECT ${value} AS "group", COUNT(*) AS "total" FROM ${source} GROUP BY ${value}`
    const groups = await this.driver.all({ sql, params })
    return new Map(groups.map(({ group, total }) => [group as string, total as number]))
  }

  private match({ where = {}, range = [], overlaps = {}, without }: Filter<Entities[K]>) {
    const conditions: string[] = []
    const params: SqlValue[] = []

    for (const [field, expected] of Object.entries(where)) {
      if (expected === undefined) continue
      const type = this.columnType(field)
      const column = quote(field)
      if (Array.isArray(expected)) {
        if (!expected.length) return null
        params.push(JSON.stringify(expected.map((value) => encode(value, type))))
        const included = `${column} IN (SELECT value FROM json_each(?))`
        conditions.push(expected.includes(null) ? `(${included} OR ${column} IS NULL)` : included)
      } else {
        params.push(encode(expected, type))
        conditions.push(`${column} IS ?`)
      }
    }

    for (const { field, from, to } of [range].flat()) {
      this.columnType(field)
      for (const [operator, bound] of [['>=', from], ['<=', to]] as const) {
        if (bound === undefined) continue
        params.push(bound)
        conditions.push(`${quote(field)} ${operator} ?`)
      }
    }

    for (const [field, values] of Object.entries(overlaps)) {
      if (this.columnType(field) !== 'json') throw new Error(`Not a list: ${this.table}.${field}`)
      params.push(JSON.stringify(values))
      conditions.push(
        `EXISTS (SELECT 1 FROM json_each(${quote(field)}) WHERE value IN (SELECT value FROM json_each(?)))`,
      )
    }

    if (without?.values.length) {
      this.columnType(without.field)
      params.push(JSON.stringify(without.values))
      conditions.push(`${quote(without.field)} NOT IN (SELECT value FROM json_each(?))`)
    }

    return { conditions, params }
  }

  private columnType(field: string) {
    const columns = columnsOf(this.table)
    if (!Object.hasOwn(columns, field)) throw new Error(`Unknown column: ${this.table}.${field}`)
    return columns[field]
  }

  private toEntity(row: SqlRow) {
    return Object.fromEntries(
      Object.entries(columnsOf(this.table)).map(([field, type]) => [field, decode(row[field], type)]),
    ) as unknown as Entities[K]
  }
}

function toStatement({ type, collection }: Change, values: string[], condition: string): SqlStatement {
  const table = quote(collection)
  const params = [`[${values.join(',')}]`]
  if (type === 'remove') {
    return { sql: `DELETE FROM ${table} WHERE ${condition} AND "id" IN (SELECT value FROM json_each(?))`, params }
  }
  const names = Object.keys(columnsOf(collection)).map(quote)
  const cells = names.map((_, index) => `value ->> ${index}`)
  const updates = names.filter((name) => name !== '"id"').map((name) => `${name} = excluded.${name}`)
  return {
    sql: `INSERT INTO ${table} (${names.join(', ')}) SELECT ${cells.join(', ')} FROM json_each(?) WHERE ${condition} ON CONFLICT ("id") DO UPDATE SET ${updates.join(', ')}`,
    params,
  }
}

// D1 limits the queries of one request and the size of one parameter.
function pack<T extends { type?: string; collection: EntityName }>(items: readonly T[], valueOf: (item: T) => unknown) {
  const groups: { first: T; values: string[]; length: number }[] = []
  for (const item of items) {
    const value = JSON.stringify(valueOf(item))
    const last = groups.at(-1)
    if (
      last?.first.type === item.type &&
      last?.first.collection === item.collection &&
      last.length + value.length <= maxParameterLength
    ) {
      last.values.push(value)
      last.length += value.length
    } else {
      groups.push({ first: item, values: [value], length: value.length })
    }
  }
  return groups
}

const toStatements = (changes: readonly Change[], condition = 'true'): SqlStatement[] =>
  pack(changes, (change) => (change.type === 'remove' ? change.key : valuesOf(change.collection, change.entity))).map(
    ({ first, values }) => toStatement(first, values, condition),
  )

// SQLite has no other way to give up a batch than an error, and this text is no JSON.
const toChecks = (expected: readonly Stored[]): SqlStatement[] =>
  pack(expected, ({ collection, entity }) => valuesOf(collection, entity)).map(({ first: { collection }, values }) => {
    const isSame = Object.keys(columnsOf(collection)).map((column, index) => `saved.${quote(column)} IS expected.value ->> ${index}`)
    const same = `SELECT 1 FROM ${quote(collection)} AS saved WHERE ${isSame.join(' AND ')}`
    return {
      sql: `SELECT json(CASE WHEN EXISTS (SELECT 1 FROM json_each(?) AS expected WHERE NOT EXISTS (${same})) THEN 'changed' END)`,
      params: [`[${values.join(',')}]`],
    }
  })

// Holds while the statement before it, in the same batch, changed a row.
const FOLLOWS = 'changes() > 0'

const isStored = (collection: EntityName) =>
  Object.keys(columnsOf(collection)).map((column) => `${quote(column)} IS ?`).join(' AND ')

const valuesOf = (collection: EntityName, entity: object) => Object.values(toSqlRow(collection, entity))

// The first statement checks every row, and each later one follows the one before.
const toUpdate = ({ collection, before, after }: Replacement, index: number, all: readonly Replacement[]): SqlStatement => {
  const columns = Object.keys(columnsOf(collection)).map((column) => `${quote(column)} = ?`)
  const update = `UPDATE ${quote(collection)} SET ${columns.join(', ')} WHERE`
  if (index) return { sql: `${update} "id" = ? AND ${FOLLOWS}`, params: [...valuesOf(collection, after), before.id] }
  const others = all.slice(1)
  const conditions = [
    isStored(collection),
    ...others.map((other) => `EXISTS (SELECT 1 FROM ${quote(other.collection)} WHERE ${isStored(other.collection)})`),
  ]
  return {
    sql: `${update} ${conditions.join(' AND ')} RETURNING "id"`,
    params: [
      ...valuesOf(collection, after),
      ...valuesOf(collection, before),
      ...others.flatMap((other) => valuesOf(other.collection, other.before)),
    ],
  }
}

async function translateConflicts<T>(write: Promise<T>): Promise<T> {
  try {
    return await write
  } catch (error) {
    if (String(error).includes('malformed JSON')) throw changedMeanwhile()
    const rule = uniqueRules.find(({ collection, fields }) =>
      String(error).includes(`UNIQUE constraint failed: ${collection}.${fields[0]}`),
    )
    throw rule ? rule.taken() : error
  }
}

export const createSqlStore = (driver: SqlDriver): Store => ({
  users: new SqlRepository(driver, 'users'),
  identities: new SqlRepository(driver, 'identities'),
  dreams: new SqlRepository(driver, 'dreams'),
  categories: new SqlRepository(driver, 'categories'),
  artworks: new SqlRepository(driver, 'artworks'),
  comments: new SqlRepository(driver, 'comments'),
  editLogs: new SqlRepository(driver, 'editLogs'),
  rateLimits: new SqlRepository(driver, 'rateLimits'),
  settings: new SqlRepository(driver, 'settings'),
  ties: new SqlRepository(driver, 'ties'),
  conversations: new SqlRepository(driver, 'conversations'),
  messages: new SqlRepository(driver, 'messages'),
  reports: new SqlRepository(driver, 'reports'),
  matchProfiles: new SqlRepository(driver, 'matchProfiles'),
  matchTraits: new SqlRepository(driver, 'matchTraits'),
  matchLists: new SqlRepository(driver, 'matchLists'),
  matches: new SqlRepository(driver, 'matches'),
  securities: new SqlRepository(driver, 'securities'),
  passkeys: new SqlRepository(driver, 'passkeys'),
  async commit(changes, expected = []) {
    if (changes.length) await translateConflicts(driver.batch([...toChecks(expected), ...toStatements(changes)]))
  },
  async replace(replacements, changes = []) {
    const [replaced] = await translateConflicts(
      driver.batch([...replacements.map(toUpdate), ...toStatements(changes, FOLLOWS)]),
    )
    return replaced.length > 0
  },
})
