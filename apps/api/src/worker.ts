import { createGoogleRequest, createSheetsStore, prepareSpreadsheet } from '@dreamer/storage/google-sheets'
import { createMemoryCounters } from '@dreamer/storage/memory'
import { createD1Driver, createSqlCounters, createSqlStore, type D1Client } from '@dreamer/storage/sql'
import type { Context } from 'hono'
import { createApp } from './app'
import { readEnvironment, type Environment } from './environment'
import { addressKey, createCounterRates, type CheckRate, type Rate } from './limits'

interface Env extends Environment {
  DB: D1Client
}

type RateBindings = { [K in `RATE_${Uppercase<Rate>}`]?: { limit(options: { key: string }): Promise<{ success: boolean }> } }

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

export default {
  async fetch(request: Request, env: Env) {
    openApp ??= createAppOpener(env)
    return (await openApp()).fetch(request)
  },
}
