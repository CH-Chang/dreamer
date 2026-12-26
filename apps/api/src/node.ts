import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { serve } from '@hono/node-server'
import { getConnInfo } from '@hono/node-server/conninfo'
import { serveStatic } from '@hono/node-server/serve-static'
import { createGoogleRequest, createSheetsStore, prepareSpreadsheet } from '@dreamer/storage/google-sheets'
import { createMemoryCounters } from '@dreamer/storage/memory'
import { createSqliteDriver, createSqlCounters, createSqlStore, migrate } from '@dreamer/storage/sql'
import { Hono } from 'hono'
import { createApp } from './app'
import { readEnvironment } from './environment'
import { createCounterRates } from './limits'
import { readWellKnown } from './well-known'

const {
  SQLITE_PATH = 'data/dreamer.db',
  SPREADSHEET_ID,
  WEB_ROOT = '../web/dist',
  NODE_ENV,
  PORT = '3001',
} = process.env
const options = readEnvironment(process.env)

async function createPersistence() {
  mkdirSync(dirname(SQLITE_PATH), { recursive: true })
  const database = new DatabaseSync(SQLITE_PATH)
  database.exec('PRAGMA journal_mode = WAL')
  const driver = createSqliteDriver(database)
  await migrate(driver)
  const counters = createSqlCounters(driver)
  if (SPREADSHEET_ID) {
    const request = createGoogleRequest(options.serviceAccount.getAccessToken, options.fetch)
    await prepareSpreadsheet(request, SPREADSHEET_ID)
    return { store: createSheetsStore(request, SPREADSHEET_ID), counters }
  }
  return { store: createSqlStore(driver), counters }
}

const app = createApp({
  ...options,
  ...(await createPersistence()),
  checkRate: createCounterRates(createMemoryCounters(), options.now),
  addressOf: (c) => getConnInfo(c).remote.address ?? '',
  secureCookies: NODE_ENV === 'production',
})

const server = new Hono()
server.all('/api/*', (c) => app.fetch(c.req.raw, c.env))
server.get('/.well-known/*', (c) => readWellKnown(c.req.path, options) ?? c.notFound())
server.use(serveStatic({ root: WEB_ROOT }))
server.get('*', serveStatic({ root: WEB_ROOT, path: 'index.html' }))

serve({ fetch: server.fetch, port: Number(PORT) }, ({ port }) => console.log(`Dreamer listening on ${port}`))
