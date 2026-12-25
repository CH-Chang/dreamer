import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { createGoogleRequest, createSheetsStore, prepareSpreadsheet } from '@dreamer/storage/google-sheets'
import { createMemoryNonceGuard } from '@dreamer/storage/memory'
import { createSqliteDriver, createSqlNonceGuard, createSqlStore, migrate } from '@dreamer/storage/sql'
import { Hono } from 'hono'
import { createApp } from './app'
import { readEnvironment } from './environment'

const {
  SQLITE_PATH = 'data/dreamer.db',
  SPREADSHEET_ID,
  WEB_ROOT = '../web/dist',
  NODE_ENV,
  PORT = '3001',
} = process.env
const options = readEnvironment(process.env)

async function createPersistence() {
  if (SPREADSHEET_ID) {
    const request = createGoogleRequest(options.serviceAccount.getAccessToken, options.fetch)
    await prepareSpreadsheet(request, SPREADSHEET_ID)
    return { store: createSheetsStore(request, SPREADSHEET_ID), claimNonce: createMemoryNonceGuard() }
  }
  mkdirSync(dirname(SQLITE_PATH), { recursive: true })
  const database = new DatabaseSync(SQLITE_PATH)
  database.exec('PRAGMA journal_mode = WAL')
  const driver = createSqliteDriver(database)
  await migrate(driver)
  return { store: createSqlStore(driver), claimNonce: createSqlNonceGuard(driver) }
}

const app = createApp({ ...options, ...(await createPersistence()), secureCookies: NODE_ENV === 'production' })

const server = new Hono()
server.all('/api/*', (c) => app.fetch(c.req.raw))
server.use(serveStatic({ root: WEB_ROOT }))
server.get('*', serveStatic({ root: WEB_ROOT, path: 'index.html' }))

serve({ fetch: server.fetch, port: Number(PORT) }, ({ port }) => console.log(`Dreamer listening on ${port}`))
