import { createGoogleRequest, createSheetsStore, prepareSpreadsheet } from '@dreamer/storage/google-sheets'
import { createMemoryCounters } from '@dreamer/storage/memory'
import { createD1Driver, createSqlCounters, createSqlStore, type D1Client } from '@dreamer/storage/sql'
import type { Context } from 'hono'
import { createApp } from './app'
import { createEmbedder, type AiBinding } from './embedder'
import { readEnvironment, readOrigins, type Environment } from './environment'
import { addressKey, createCounterRates, type CheckRate, type Rate } from './limits'
import { createRealtime, type InboxNamespace } from './realtime'
import { readWellKnown } from './well-known'

export { Inbox } from './inbox'

interface Env extends Environment {
  DB: D1Client
  INBOX?: InboxNamespace
  AI?: AiBinding
  ASSETS: { fetch(request: Request): Promise<Response> }
}

type RateBindings = { [K in `RATE_${Uppercase<Rate>}`]?: { limit(options: { key: string }): Promise<{ success: boolean }> } }

type WorkerContext = NonNullable<Parameters<ReturnType<typeof createApp>['fetch']>[2]>

type OpenApp = () => Promise<ReturnType<typeof createApp>>

function createAppOpener(env: Env & RateBindings): OpenApp {
  const driver = createD1Driver(env.DB)
  const environment = readEnvironment(env)
  // Without the bindings every isolate counts for itself.
  const countRate = createCounterRates(createMemoryCounters(), environment.now)
  const checkRate: CheckRate = async (rate, key) => {
    const binding = env[`RATE_${rate.toUpperCase() as Uppercase<Rate>}`]
    return binding ? (await binding.limit({ key })).success : countRate(rate, key)
  }
  const options = {
    ...environment,
    counters: createSqlCounters(driver),
    checkRate,
    addressOf: (c: Context) => addressKey(c.req.header('CF-Connecting-IP') ?? ''),
    secureCookies: true,
    realtime: env.INBOX && createRealtime(env.INBOX),
    embed: env.AI && createEmbedder(env.AI),
  }
  const { SPREADSHEET_ID: spreadsheetId } = env
  if (!spreadsheetId) {
    const app = createApp({ ...options, store: createSqlStore(driver) })
    return async () => app
  }

  const request = createGoogleRequest(options.serviceAccount.getAccessToken, options.fetch)
  let prepared = false
  // Workers cannot await another request's pending fetch, so each request gets its own store.
  return async () => {
    if (!prepared) await prepareSpreadsheet(request, spreadsheetId)
    prepared = true
    return createApp({ ...options, store: createSheetsStore(request, spreadsheetId) })
  }
}

let openApp: OpenApp | undefined

// A missing script must not be answered with the page, which browsers would keep for a year.
const servePage = (request: Request, { ASSETS }: Env, { pathname }: URL) =>
  pathname.startsWith('/assets/')
    ? new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
    : ASSETS.fetch(new Request(new URL('/', request.url), request))

export default {
  async fetch(request: Request, env: Env, context: WorkerContext) {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/.well-known/')) {
      const document = readWellKnown(url.pathname, readOrigins(env))
      if (document) return document
    }
    if (!url.pathname.startsWith('/api/')) return servePage(request, env, url)
    openApp ??= createAppOpener(env)
    return (await openApp()).fetch(request, env, context)
  },
}
