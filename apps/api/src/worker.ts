import { createGoogleRequest, createSheetsStore, prepareSpreadsheet } from '@dreamer/storage/google-sheets'
import { createD1Driver, createSqlNonceGuard, createSqlStore, type D1Client } from '@dreamer/storage/sql'
import { createApp } from './app'
import { readEnvironment, type Environment } from './environment'

interface Env extends Environment {
  DB: D1Client
}

type OpenApp = () => Promise<ReturnType<typeof createApp>>

function createAppOpener(env: Env): OpenApp {
  const driver = createD1Driver(env.DB)
  const options = { ...readEnvironment(env), claimNonce: createSqlNonceGuard(driver), secureCookies: true }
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
