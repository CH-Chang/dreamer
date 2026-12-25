import type { Store } from '@dreamer/core'
import { createGoogleRequest, createSheetsStore, prepareSpreadsheet } from '../src/google-sheets'
import { createMemoryStore } from '../src/memory'
import { createD1Driver, createSqliteDriver, createSqlStore, migrate, type SqlValue } from '../src/sql'
import { createFakeGoogle } from './fake-google'

const { DatabaseSync } = process.getBuiltinModule('node:sqlite')

export const createSqlite = async () => {
  const driver = createSqliteDriver(new DatabaseSync(':memory:'))
  await migrate(driver)
  await migrate(driver)
  return driver
}

function createFakeD1() {
  const driver = createSqliteDriver(new DatabaseSync(':memory:'))
  const statement = (sql: string, params: SqlValue[]) => ({
    sql,
    params,
    bind: (...values: unknown[]) => statement(sql, values as SqlValue[]),
    all: async () => ({ results: await driver.all({ sql, params }) }),
  })
  type Statement = ReturnType<typeof statement>
  const batch = async (items: Statement[]) => (await driver.batch(items)).map((results) => ({ results }))
  return { prepare: (sql: string): Statement => statement(sql, []), batch }
}

const createD1Store = async () => {
  const driver = createD1Driver(createFakeD1() as unknown as Parameters<typeof createD1Driver>[0])
  await migrate(driver)
  return createSqlStore(driver)
}

export const openSheets = (...options: Parameters<typeof createFakeGoogle>) => {
  const google = createFakeGoogle(...options)
  const request = createGoogleRequest(async () => 'token', google.fetcher, async () => {})
  return { ...google, request, open: (cacheMs?: number) => createSheetsStore(request, 'sheet', cacheMs) }
}

const createFakeSheetsStore = async () => {
  const { request, open } = openSheets()
  await prepareSpreadsheet(request, 'sheet')
  return open()
}

export const storeFactories: [string, () => Promise<Store>][] = [
  ['memory', async () => createMemoryStore()],
  ['sqlite', async () => createSqlStore(await createSqlite())],
  ['d1', createD1Store],
  ['google sheets', createFakeSheetsStore],
  ['google sheets without cache', async () => {
    const { request, open } = openSheets()
    await prepareSpreadsheet(request, 'sheet')
    return open(0)
  }],
]
