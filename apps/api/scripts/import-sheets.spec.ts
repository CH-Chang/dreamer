import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { createUsecases } from '@dreamer/core'
import { createMemoryCounters } from '@dreamer/storage/memory'
import { createSqliteDriver, createSqlStore, migrations } from '@dreamer/storage/sql'
import { expect, it } from 'vitest'
import { parseCsv, sheetsToSql } from './sheets-to-sql'

const pathOf = (path: string) => fileURLToPath(new URL(path, import.meta.url))

function openDatabase(sql: string) {
  const database = new DatabaseSync(':memory:')
  for (const file of readdirSync(pathOf('../migrations'))) database.exec(readFileSync(pathOf(`../migrations/${file}`), 'utf8'))
  database.exec(sql)
  database.exec(sql)
  return createSqlStore(createSqliteDriver(database))
}

it('keeps the migration files equal to the schema', () => {
  for (const [name, statements] of Object.entries(migrations)) {
    expect(readFileSync(pathOf(`../migrations/${name}.sql`), 'utf8')).toBe(`${statements.join(';\n')};\n`)
  }
})

it('imports a folder of CSV files and can run twice', { timeout: 60_000 }, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'dreamer-import-'))
  try {
    const out = join(folder, 'import.sql')
    const cli = fileURLToPath(import.meta.resolve('tsx/cli'))
    execFileSync(process.execPath, [cli, pathOf('import-sheets.ts'), '--csv', pathOf('fixtures'), '--out', out], { stdio: 'pipe' })
    const store = openDatabase(readFileSync(out, 'utf8'))
    expect(await store.dreams.find({ orderBy: { field: 'id', direction: 'asc' } })).toMatchObject([
      { id: 'd1', date: '2026-08-09', description: '第一行\n第二行, "引號" \'x\'', tags: ['c1'], visibility: 'private' },
      { id: 'd2', title: '新' },
      { id: 'd3', visibility: 'public', updated_at: '' },
      { id: 'd4', date: '8/12/2026' },
    ])
    const [user, ...others] = await store.users.find()
    expect(others).toEqual([])
    expect(user).toMatchObject({ email: 'a@x.com', handle: 'dreamer_2', role: 'admin', language: 'en-US', ai_mode: 'system' })
    expect(user.id).toMatch(/^[0-9a-f]{32}$/)
    const where = { user_id: user.id }
    expect(await store.dreams.count({ where })).toBe(4)
    expect(await store.artworks.count({ where })).toBe(2)
    expect(await store.identities.find()).toMatchObject([{ ...where, provider: 'google', subject: 'pending:a@x.com' }])
    expect(await store.artworks.get('v1')).toMatchObject({ kind: 'video', url: 'drive://1', with_character: true })
    expect(await store.artworks.get('p1')).toMatchObject({ kind: 'comic', status: 'generating', mode: 'custom' })
    expect(await store.rateLimits.get('r1')).toMatchObject({ daily_limit: 0, monthly_limit: 60 })
  } finally {
    rmSync(folder, { recursive: true })
  }
})

it('counts rows and reports skipped, duplicate and odd ones', () => {
  const dreams = parseCsv(readFileSync(pathOf('fixtures/dreams.csv'), 'utf8'))
  const { counts, warnings } = sheetsToSql({ dreams })
  expect(counts).toMatchObject({ dreams: 4, artworks: 0 })
  expect(warnings.filter((warning) => warning.startsWith('dreams'))).toEqual([
    'dreams 第 7 列：沒有主鍵，已略過',
    'dreams 第 4 列：主鍵 d2 重複，改用第 5 列',
    'dreams 第 8 列：日期 8/12/2026 無法辨識，已照原樣匯入',
  ])
  expect(warnings).toContain('找不到工作表 comments')
})

it('replaces emails with user ids everywhere and keeps changed accounts on a second import', async () => {
  const time = '2026-08-01T00:00:00.000Z'
  const values = {
    users: [['email', 'name', 'role'], ['A@x.com', 'A', 'admin'], ['b@x.com', 'B', '']],
    comments: [
      ['id', 'dream_id', 'email', 'content', 'mentions', 'created_at'],
      ['c1', 'd1', 'a@x.com', 'hi', '["b@x.com"]', time],
    ],
    categories: [['id', 'email', 'name'], ['k1', 'b@x.com', '海']],
    rate_limits: [
      ['id', 'type', 'scope', 'daily_limit', 'monthly_limit'],
      ['r1', 'comic', 'b@x.com', '2', '3'],
      ['r2', 'comic', 'system', '7', '8'],
    ],
  }
  const { sql } = sheetsToSql(values)
  expect(sheetsToSql(values).sql).toBe(sql)
  const database = new DatabaseSync(':memory:')
  database.exec(migrations['0001_init'].join(';'))
  database.exec(sql)
  const store = createSqlStore(createSqliteDriver(database))
  const [a, b] = await store.users.find({ orderBy: { field: 'name', direction: 'asc' } })
  expect(await store.comments.get('c1')).toMatchObject({ user_id: a.id, mentions: [b.id] })
  expect(await store.categories.get('k1')).toMatchObject({ user_id: b.id })
  expect([a.role, b.role]).toEqual(['admin', 'user'])
  expect((await store.rateLimits.find()).map(({ scope }) => scope).sort()).toEqual([b.id, 'system'].sort())

  const app = createUsecases({ store, counters: createMemoryCounters(), createId: () => crypto.randomUUID(), now: () => new Date(time) })
  const google = { provider: 'google', subject: '1', email: 'a@x.com', name: '', photoUrl: null }
  await expect(app.users.signIn(google)).rejects.toMatchObject({ reason: 'needs_consent' })
  expect(await app.users.signIn({ ...google, acceptedTerms: true })).toMatchObject({ id: a.id, handle: a.handle })
  expect(await app.artworks.usage(b.id, 'comic')).toMatchObject({ daily_limit: 2, monthly_limit: 3 })
  expect(await app.artworks.usage(a.id, 'comic')).toMatchObject({ daily_limit: 7, monthly_limit: 8 })
  expect(await app.rateLimits.list(a.id)).toContainEqual(expect.objectContaining({ id: 'r1', scope: b.handle }))
  await app.users.update(a.id, { handle: 'moon' })
  database.exec(sql)
  expect(await app.users.signIn(google)).toMatchObject({ id: a.id, handle: 'moon', role: 'admin' })
})

it('splits long text into statements D1 accepts', async () => {
  const description = "夢'🌙".repeat(12_000)
  const { sql } = sheetsToSql({ dreams: [['id', 'email', 'date', 'description'], ['d1', 'a@x.com', '2026-08-10', description]] })
  expect(Math.max(...sql.split('\n').map((line) => Buffer.byteLength(line)))).toBeLessThan(100_000)
  expect((await openDatabase(sql).dreams.get('d1'))?.description).toBe(description)
})

it('parses quoted cells, line endings and empty cells', () => {
  expect(parseCsv('\uFEFFa,b\r\n"x\r\n,""y""",\r\n,\n1,2')).toEqual([['a', 'b'], ['x\r\n,"y"', ''], ['', ''], ['1', '2']])
  expect(parseCsv(`"${'""\n'.repeat(25_000)}"`)).toEqual([['"\n'.repeat(25_000)]])
  expect(parseCsv('a,')).toEqual([['a', '']])
  expect(parseCsv('')).toEqual([])
  expect(() => parseCsv('a"b')).toThrow('第 1 列')
})
