import { createUsecases, remove, save, swap } from '@dreamer/core'
import { describe, expect, it } from 'vitest'
import { createMemoryCounters } from '../src/memory'
import { createSqliteDriver, createSqlStore, migrate, migrations, type SqlStatement } from '../src/sql'
import { artwork, at, comment, dream, editLog, identity, message, user } from './entities'
import { createSqlite } from './stores'

const { DatabaseSync } = process.getBuiltinModule('node:sqlite')

it('adds the later tables to a live database and nothing else', async () => {
  const database = new DatabaseSync(':memory:')
  const live = ['0001_init', '0002_counters']
  for (const name of live) database.exec(migrations[name].join(';'))
  database.exec('CREATE TABLE "migrations" ("name" TEXT NOT NULL PRIMARY KEY)')
  for (const name of live) database.prepare('INSERT INTO "migrations" VALUES (?)').run(name)
  const read = () => database.prepare('SELECT "name", "tbl_name", "sql" FROM sqlite_master ORDER BY "name"').all() as { tbl_name: string }[]
  const before = read()
  const driver = createSqliteDriver(database)
  await createSqlStore(driver).commit([save('users', user('u1'))])
  await migrate(driver)
  const added = new Set(['ties', 'conversations', 'messages', 'reports', 'matchProfiles', 'matchTraits', 'matchLists', 'matches', 'securities', 'passkeys'])
  expect(read().filter(({ tbl_name }) => !added.has(tbl_name))).toEqual(before)
  expect(new Set(read().map(({ tbl_name }) => tbl_name)).size).toBe(new Set(before.map(({ tbl_name }) => tbl_name)).size + added.size)
  expect(await createSqlStore(driver).users.count()).toBe(1)
})

it('keeps messages from before photos seen once', async () => {
  const database = new DatabaseSync(':memory:')
  const live = Object.keys(migrations).filter((name) => name < '0006')
  for (const name of live) database.exec(migrations[name].join(';'))
  database.exec('CREATE TABLE "migrations" ("name" TEXT NOT NULL PRIMARY KEY)')
  for (const name of live) database.prepare('INSERT INTO "migrations" VALUES (?)').run(name)
  const { once: _, opened_at: __, opened_by: ___, attachment, ...old } = message('n1')
  const names = [...Object.keys(old), 'attachment']
  database
    .prepare(`INSERT INTO "messages" (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`)
    .run(...Object.values(old) as string[], JSON.stringify(attachment))
  const driver = createSqliteDriver(database)
  await migrate(driver)
  const store = createSqlStore(driver)
  expect(await store.messages.get('n1')).toEqual(message('n1'))
  expect(await store.replace([swap('messages', message('n1'), message('n1', { text: '改' }))])).toBe(true)
})

it('upgrades a live database, keeps its rows and counts what was already generated', async () => {
  const database = new DatabaseSync(':memory:')
  database.exec(migrations['0001_init'].join(';'))
  database.exec(`CREATE TABLE "migrations" ("name" TEXT NOT NULL PRIMARY KEY); INSERT INTO "migrations" VALUES ('0001_init')`)
  const driver = createSqliteDriver(database)
  const store = createSqlStore(driver)
  const created_at = new Date().toISOString()
  const works = [
    artwork('v1', { created_at, operation: 'claimed', status: 'done' }),
    artwork('v2', { created_at, operation: 'claimed', status: 'failed' }),
    artwork('v3', { created_at, operation: '', status: 'failed' }),
    artwork('v4', { created_at, operation: 'operations/1', mode: 'custom' }),
    artwork('v5', { created_at: at, operation: 'claimed' }),
  ]
  await store.commit([save('users', user('u1')), ...works.map((work) => save('artworks', work))])
  await migrate(driver)
  expect(await store.artworks.count()).toBe(5)
  const local = new Date(Date.parse(created_at) + 8 * 3_600_000).toISOString()
  const rows = await driver.all({ sql: 'SELECT * FROM "counters" ORDER BY "id"', params: [] })
  const prefix = `${works[0].kind}:${works[0].user_id}:`
  expect(rows.map(({ id, count }) => [id, count])).toEqual([
    [prefix + local.slice(0, 7), 2],
    [prefix + local.slice(0, 10), 2],
  ])
  for (const { expires_at } of rows) expect(expires_at).toBeGreaterThan(Date.now())
})

describe('sql store', () => {
  it('rolls back the whole commit when one change fails', async () => {
    const store = createSqlStore(await createSqlite())
    const broken = { ...dream('d2'), title: undefined as unknown as string }
    await expect(store.commit([save('dreams', dream('d1')), save('dreams', broken)])).rejects.toThrow()
    expect(await store.dreams.find()).toEqual([])
  })

  it('rejects unknown columns instead of building SQL from them', async () => {
    const store = createSqlStore(await createSqlite())
    const where = { 'id" OR 1=1 --': 'x' } as object
    await expect(store.dreams.find({ where })).rejects.toThrow('Unknown column')
  })

  it('keeps values out of the SQL text', async () => {
    const store = createSqlStore(await createSqlite())
    await store.commit([save('dreams', dream('d1'))])
    expect(await store.dreams.find({ where: { user_id: "x' OR '1'='1" } })).toEqual([])
  })

  it('writes thousands of rows with few queries', async () => {
    const driver = await createSqlite()
    let queries = 0
    const store = createSqlStore({
      ...driver,
      batch: (statements) => {
        queries += statements.length
        return driver.batch(statements)
      },
    })
    const dreams = Array.from({ length: 3_000 }, (_, index) => dream(`d${index}`, { description: '夢'.repeat(500) }))
    await store.commit(dreams.map((entity) => save('dreams', entity)))
    expect(await store.dreams.count()).toBe(3_000)
    expect(queries).toBeLessThan(10)
    await store.commit([...dreams.map(({ id }) => remove('dreams', id)), remove('users', 'u1')])
    expect(await store.dreams.count()).toBe(0)
    expect(queries).toBeLessThan(12)
  })

  it('deletes a heavy account within the query limit of one request, and only as a whole', async () => {
    const driver = await createSqlite()
    let queries = 0
    let failing = true
    const store = createSqlStore({
      all: (statement) => {
        queries++
        return driver.all(statement)
      },
      batch: (statements) => {
        queries += statements.length
        return driver.batch(failing ? [...statements, { sql: 'broken', params: [] }] : statements)
      },
    })
    const many = Array.from({ length: 1_000 }, (_, index) => index)
    const own = { user_id: 'u1' }
    await createSqlStore(driver).commit([
      save('users', user('u1')),
      save('identities', identity('i1')),
      save('dreams', dream('foreign', { user_id: 'u2' })),
      ...many.map((index) => save('dreams', dream(`d${index}`, own))),
      ...many.map((index) => save('artworks', artwork(`v${index}`, { ...own, mode: index % 2 ? 'custom' : 'system' }))),
      ...many.map((index) => save('comments', comment(`c${index}`, { ...own, dream_id: 'foreign' }))),
      ...many.map((index) => save('comments', comment(`r${index}`, { user_id: 'u2', dream_id: 'foreign', parent_id: `c${index * 2}` }))),
      ...many.map((index) => save('editLogs', editLog(`l${index}`, { dream_id: `d${index}` }))),
    ])
    const { users } = createUsecases({ store, counters: createMemoryCounters(), createId: () => 'id', now: () => new Date('2026-08-11T00:00:00Z') })
    await expect(users.deleteAccount('u1', 'moon')).rejects.toThrow()
    expect(await store.dreams.count()).toBe(1_001)

    failing = false
    queries = 0
    await users.deleteAccount('u1', 'moon')
    expect(queries).toBeLessThan(35)
    expect([await store.dreams.count(), await store.artworks.count(), await store.editLogs.count()]).toEqual([1, 0, 0])
    expect(await store.comments.count({ where: own })).toBe(0)
    expect(await store.comments.count({ where: { user_id: '' } })).toBe(500)
  })

  it('answers frequent reads from an index without sorting', async () => {
    const driver = await createSqlite()
    const plans: string[] = []
    const store = createSqlStore({
      ...driver,
      async all({ sql, params }: SqlStatement) {
        const plan = await driver.all({ sql: `EXPLAIN QUERY PLAN ${sql}`, params })
        plans.push(plan.map(({ detail }) => detail).join('; '))
        return sql.includes('COUNT') ? [{ total: 0 }] : []
      },
    })
    await store.dreams.count({ where: { user_id: 'a', visibility: 'public' } })
    expect(plans.pop()).toContain('USING COVERING INDEX')
    await store.dreams.find({
      where: { user_id: 'a', visibility: 'public' },
      orderBy: { field: 'created_at', direction: 'desc' },
      after: { value: '1', key: '1' },
      limit: 11,
    })
    await store.dreams.find({ where: { user_id: 'a' }, range: { field: 'date', from: '1', to: '2' } })
    await store.dreams.find({
      where: { visibility: 'public' },
      orderBy: { field: 'created_at', direction: 'desc' },
      after: { value: '1', key: '1' },
      limit: 11,
    })
    await store.artworks.find({ where: { dream_id: ['a', 'b'] } })
    await store.artworks.find({ where: { user_id: 'a', kind: 'video' }, range: { field: 'created_at', from: '1' } })
    await store.artworks.find({ where: { url: artwork('v').url } })
    await store.comments.find({ where: { dream_id: 'a' } })
    await store.comments.find({ where: { user_id: 'a' } })
    await store.comments.countBy('dream_id', { where: { dream_id: ['a', 'b'] }, range: { field: 'user_id', from: ' ' } })
    await store.users.find({ where: { handle: user('u').handle }, limit: 1 })
    await store.identities.find({ where: { provider: 'google', subject: '1' }, limit: 1 })
    const page = { after: { value: '1', key: '1' }, limit: 31 }
    const pair = { user_id: ['a', 'b'], other_id: ['a', 'b'] }
    const byFollow = { orderBy: { field: 'followed_at', direction: 'desc' }, ...page } as const
    await store.ties.find({ where: { user_id: 'a', other_id: 'b' }, limit: 1 })
    await store.ties.find({ where: pair })
    await store.ties.find({ where: { other_id: 'a', follows: true }, ...byFollow })
    await store.ties.find({ where: { user_id: 'a', follows: true }, ...byFollow })
    await store.ties.find({ where: { user_id: 'a', follows: true, followed_by: true }, ...byFollow })
    await store.ties.find({ where: { user_id: 'a', is_hidden: true, blocks: true }, orderBy: { field: 'hidden_at', direction: 'desc' }, ...page })
    await store.ties.find({ where: { user_id: 'a', is_hidden: true } })
    await store.ties.count({ where: { other_id: 'a', follows: true } })
    await store.conversations.find({ where: pair })
    await store.conversations.find({ where: { user_id: 'a', box: 'open' }, orderBy: { field: 'last_at', direction: 'desc' }, ...page })
    await store.conversations.countBy('box', { where: { user_id: 'a', box: ['open', 'requests'] }, range: { field: 'unread', from: '1' } })
    await store.messages.find({ where: { thread_id: 't' }, range: { field: 'created_at', from: '' }, orderBy: { field: 'created_at', direction: 'desc' }, ...page })
    await store.messages.find({ where: { user_id: 'a', client_id: 'c' }, limit: 1 })
    await store.messages.find({ where: { url: 'drive://1' } })
    await store.messages.countBy('url', { where: { url: ['drive://1', 'drive://2'] } })
    await store.messages.find({ where: { user_id: 'a', once: true }, range: { field: 'url', from: ' ' } })
    await store.messages.keys({ where: { user_id: 'a', thread_id: '' } })
    await store.reports.find({ orderBy: { field: 'created_at', direction: 'desc' }, ...page })
    await store.dreams.find({
      where: { visibility: 'public' },
      without: { field: 'user_id', values: ['b'] },
      orderBy: { field: 'created_at', direction: 'desc' },
      ...page,
    })
    await store.dreams.find({
      where: { visibility: 'public', user_id: ['a', 'b'] },
      orderBy: { field: 'created_at', direction: 'desc' },
      ...page,
    })
    await store.reports.find({ where: { reported_id: 'a' } })
    await store.matchTraits.find({ where: { user_id: ['a', 'b'] } })
    await store.matches.find({ where: { code: 'c', user_id: 'a' }, limit: 1 })
    await store.matches.find({ where: { user_id: 'a' } })
    await store.matches.find({ where: { other_id: 'a' } })
    await store.matches.find({ where: pair })
    await store.matches.find({ where: { user_id: 'a', state: 'invitation' }, orderBy: { field: 'last_at', direction: 'desc' }, limit: 50 })
    await store.matches.countBy('state', {
      where: { user_id: 'a', state: ['open', 'revealed'] },
      range: [{ field: 'unread', from: 1 }, { field: 'last_at', from: '1' }],
    })
    await store.matchProfiles.find({
      range: [{ field: 'seen_on', from: '1' }, { field: 'dreams', from: 3 }],
      overlaps: { fits: ['x'], regions: ['*'] },
      without: { field: 'id', values: ['a'] },
      orderBy: { field: 'seen_on', direction: 'desc' },
      limit: 500,
    })
    for (const plan of plans) {
      expect(plan).toMatch(/USING (COVERING )?INDEX/)
      expect(plan).not.toMatch(/SCAN (?!json_each)|TEMP B-TREE/)
    }
  })
})
