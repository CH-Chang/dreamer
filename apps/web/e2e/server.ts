import { DatabaseSync } from 'node:sqlite'
import { save } from '@dreamer/core'
import { createMemoryNonceGuard } from '@dreamer/storage/memory'
import { createSqliteDriver, createSqlStore, migrate } from '@dreamer/storage/sql'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { createApp } from '../../api/src/app'
import { port, standaloneOrigin, standalonePort } from './sites'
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
  claimNonce: createMemoryNonceGuard(),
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
  allowedOrigins: [standaloneOrigin],
})

const googleRoutes = new Hono()
googleRoutes.post('/e2e/script', async (c) => {
  const { key, outcomes } = await c.req.json()
  google.script(key, outcomes)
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

function serveSite(root: string, port: number, api = new Hono()) {
  const site = new Hono().route('/', api).route('/', googleRoutes)
  site.use(serveStatic({ root }))
  site.get('*', serveStatic({ root, path: 'index.html' }))
  serve({ fetch: site.fetch, port, hostname: '127.0.0.1' })
}

serveSite('e2e/.standalone', standalonePort)
serveSite('dist', port, new Hono().all('/api/*', (c) => app.fetch(c.req.raw)))
