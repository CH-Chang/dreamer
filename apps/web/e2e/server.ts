import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { save } from '@dreamer/core'
import { createMemoryCounters } from '@dreamer/storage/memory'
import { createSqliteDriver, createSqlStore, migrate } from '@dreamer/storage/sql'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { createApp } from '../../api/src/app'
import { origin, port, standaloneOrigin, standalonePort } from './sites'
import { createGoogleApi, readerEmail, serviceToken } from './google-api'
import { adminName, credentialPrefix, emailOf } from './names'

const driver = createSqliteDriver(new DatabaseSync(':memory:'))
await migrate(driver)
const store = createSqlStore(driver)
const created_at = new Date().toISOString()
const admin = { id: 'admin-id', email: emailOf(adminName) }
await store.commit([
  save('users', {
    ...admin,
    handle: adminName,
    handle_changed_at: '',
    name: adminName,
    avatar_url: '',
    bio: '',
    default_visibility: 'public',
    role: 'admin',
    language: 'zh-TW',
    ai_mode: 'system',
    custom_gcp_project_id: '',
    consented_at: created_at,
    created_at,
  }),
  save('identities', {
    id: 'admin-identity',
    user_id: admin.id,
    provider: 'google',
    subject: adminName,
    email: admin.email,
    created_at,
  }),
])

const google = createGoogleApi()
const app = createApp({
  store,
  counters: createMemoryCounters(),
  checkRate: async () => true,
  addressOf: () => '127.0.0.1',
  verifiers: {
    google: async (credential) => {
      if (!credential.startsWith(credentialPrefix)) throw new Error('Unknown credential')
      const name = credential.slice(credentialPrefix.length)
      return { subject: name, email: emailOf(name), name, photoUrl: null }
    },
  },
  serviceAccount: { email: readerEmail, getAccessToken: async () => serviceToken },
  gcpProject: 'dreamer-e2e',
  fetch: google.fetch,
  now: () => new Date(),
  sessionSecret: 'e2e-only-secret-e2e-only-secret-0',
  googleClientId: 'e2e',
  secureCookies: false,
  publicOrigins: [origin],
  allowedOrigins: [standaloneOrigin],
  androidCertificates: [],
})

const googleRoutes = new Hono()
googleRoutes.post('/e2e/script', async (c) => {
  const { key, outcomes } = await c.req.json()
  google.script(key, outcomes)
  return c.body(null, 204)
})
// Makes a finished work old enough to be missed when its file is gone.
googleRoutes.post('/e2e/age', async (c) => {
  const { url } = await c.req.json()
  const artworks = await store.artworks.find({ where: { url } })
  const updated_at = new Date(Date.now() - 3_600_000).toISOString()
  await store.commit(artworks.map((artwork) => save('artworks', { ...artwork, updated_at })))
  return c.body(null, 204)
})
googleRoutes.all('/e2e/google', async (c) =>
  google
    .fetch(c.req.query('url')!, {
      method: c.req.method,
      headers: c.req.raw.headers,
      body: c.req.method === 'GET' ? undefined : await c.req.arrayBuffer(),
    })
    .catch((error: Error) => c.text(error.message, 501)),
)

const pageHeaders = readFileSync('../api/_headers', 'utf8').split(/\r?\n/).slice(1)
const policed = new Hono()
policed.use(async (c, next) => {
  await next()
  if (c.req.path.startsWith('/api/')) return
  for (const line of pageHeaders.slice(0, pageHeaders.indexOf(''))) {
    const [name, value] = line.trim().split(/: (.*)/)
    c.header(name, value)
  }
})
policed.all('/api/*', (c) => app.fetch(c.req.raw))

function serveSite(root: string, port: number, api = new Hono()) {
  const site = new Hono().route('/', api).route('/', googleRoutes)
  site.use(serveStatic({ root }))
  site.get('*', serveStatic({ root, path: 'index.html' }))
  serve({ fetch: site.fetch, port, hostname: '127.0.0.1' })
}

serveSite('e2e/.standalone', standalonePort)
serveSite('dist', port, policed)
