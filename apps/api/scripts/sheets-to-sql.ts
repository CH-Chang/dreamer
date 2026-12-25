import { createHash } from 'node:crypto'
import type { EntityName, Identity, User } from '@dreamer/core'
import {
  findPendingIdentities,
  isLimit,
  readRows,
  sheets,
  sheetTitles,
  type Entity,
  type SheetRow,
  type SheetTitle,
} from '@dreamer/storage/google-sheets'
import { toSqlRow, type SqlValue } from '@dreamer/storage/sql'

export type SheetValues = Partial<Record<SheetTitle, string[][]>>

// D1 rejects statements over 100 KB, so long text is appended in pieces.
const maxInlineLength = 6_000
const pieces = new RegExp(`[\\s\\S]{1,${maxInlineLength}}`, 'gu')

const literal = (value: SqlValue) => (typeof value === 'string' ? `'${value.replaceAll("'", "''")}'` : String(value))

const isLong = (value: SqlValue): value is string => typeof value === 'string' && value.length > maxInlineLength

export function parseCsv(csv: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  const cells = /(?:"([^"]*(?:""[^"]*)*)"|([^",\r\n]*))(,|\r\n|\r|\n|$)/gy
  const source = csv.replace(/^\uFEFF/, '')
  while (cells.lastIndex < source.length || row.length) {
    const match = cells.exec(source)
    if (!match) throw new Error(`CSV 第 ${rows.length + 1} 列格式錯誤`)
    row.push(match[1]?.replaceAll('""', '"') ?? match[2])
    if (match[3] === ',') continue
    rows.push(row)
    row = []
  }
  return rows
}

const accounts = new Set<EntityName>(['users', 'identities'])

const toUserId = (value: string) =>
  value.includes('@') ? createHash('sha256').update(`dreamer:${value.toLowerCase()}`).digest('hex').slice(0, 32) : value

function withUserIds(collection: EntityName, { entity, index }: SheetRow): Entity {
  const replaced = { ...entity }
  const field = { users: 'id', rateLimits: 'scope' }[collection as string] ?? 'user_id'
  if (field in entity) replaced[field] = toUserId(entity[field] as string)
  if (collection === 'comments') replaced.mentions = (entity.mentions as string[]).map(toUserId)
  if (collection === 'users') replaced.handle ||= `dreamer_${index + 1}`
  return replaced
}

function toStatements(collection: EntityName, entity: Entity): string[] {
  const row = toSqlRow(collection, entity)
  const columns = Object.keys(row).map((name) => `"${name}"`)
  const values = Object.values(row).map((value) => literal(isLong(value) ? '' : value))
  const insert = `INSERT INTO "${collection}" (${columns.join(', ')}) VALUES (${values.join(', ')}) ON CONFLICT ("id")`
  // A second import keeps accounts that were changed after the first one.
  if (accounts.has(collection)) return [`${insert} DO NOTHING;`]
  const updates = columns.map((column) => `${column} = excluded.${column}`)
  return [
    `${insert} DO UPDATE SET ${updates.join(', ')};`,
    ...Object.entries(row).flatMap(([name, value]) =>
      isLong(value)
        ? value
            .match(pieces)!
            .map((piece) => `UPDATE "${collection}" SET "${name}" = "${name}" || ${literal(piece)} WHERE "id" = ${literal(row.id)};`)
        : [],
    ),
  ]
}

function findProblems(title: SheetTitle, values: string[][], rows: SheetRow[]): string[] {
  const problems: string[] = []
  const report = (index: number, problem: string) => problems.push(`${title} 第 ${index + 1} 列：${problem}`)
  const keyed = new Set(rows.map(({ index }) => index))
  values.forEach((row, index) => {
    if (index && !keyed.has(index) && row.some((cell) => cell.trim())) report(index, '沒有主鍵，已略過')
  })

  const lastByKey = new Map(rows.map((row) => [row.key, row]))
  for (const row of rows) {
    const last = lastByKey.get(row.key)!
    if (last !== row) {
      report(row.index, `主鍵 ${row.key} 重複，改用第 ${last.index + 1} 列`)
      continue
    }
    if (title === 'dreams' && !/^\d{4}-\d{2}-\d{2}$/.test(String(row.entity.date))) {
      report(row.index, `日期 ${row.entity.date} 無法辨識，已照原樣匯入`)
    }
    if (title === 'rate_limits' && !['daily_limit', 'monthly_limit'].every((header) => isLimit(row.read(header)))) {
      report(row.index, '上限無法辨識，已改用預設值')
    }
  }
  return problems
}

export function sheetsToSql(values: SheetValues) {
  const counts: Record<string, number> = {}
  const warnings: string[] = []
  const statements: string[] = []
  const entities: { [K in EntityName]?: Entity[] } = {}
  for (const title of sheetTitles) {
    const { collection } = sheets[title]
    counts[collection] ??= 0
    const table = values[title]
    if (!table) {
      warnings.push(`找不到工作表 ${title}`)
      continue
    }
    const rows = readRows(title, table)
    warnings.push(...findProblems(title, table, rows))
    const latest = new Map(rows.map((row) => withUserIds(collection, row)).map((entity) => [entity.id, entity]))
    ;(entities[collection] ??= []).push(...latest.values())
  }
  const { users = [], identities = [] } = entities as { users?: User[]; identities?: Identity[] }
  entities.identities = [...identities, ...findPendingIdentities(users, identities)] as unknown as Entity[]
  for (const [collection, rows] of Object.entries(entities) as [EntityName, Entity[]][]) {
    counts[collection] = rows.length
    for (const row of rows) statements.push(...toStatements(collection, row))
  }
  return { sql: statements.map((statement) => `${statement}\n`).join(''), counts, warnings }
}
