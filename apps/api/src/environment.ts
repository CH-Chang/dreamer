import type { AppOptions } from './app'
import { createGoogleVerifier } from './auth'
import { createServiceAccount } from './service-account'

export interface Environment {
  GOOGLE_CLIENT_IDS: string
  SESSION_SECRET: string
  GOOGLE_SERVICE_ACCOUNT: string
  GCP_PROJECT_ID: string
  PUBLIC_ORIGINS: string
  ALLOWED_ORIGINS?: string
  SPREADSHEET_ID?: string
}

const required = ['GOOGLE_CLIENT_IDS', 'SESSION_SECRET', 'GOOGLE_SERVICE_ACCOUNT', 'GCP_PROJECT_ID', 'PUBLIC_ORIGINS'] as const

const parseList = (list = '') => list.split(',').map((item) => item.trim()).filter(Boolean)

export function readEnvironment(
  env: Partial<Environment>,
): Omit<AppOptions, 'store' | 'counters' | 'checkRate' | 'addressOf' | 'secureCookies'> {
  const missing = required.filter((name) => !env[name])
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`)

  const { GOOGLE_CLIENT_IDS, SESSION_SECRET, GOOGLE_SERVICE_ACCOUNT, GCP_PROJECT_ID, PUBLIC_ORIGINS, ALLOWED_ORIGINS } =
    env as Environment
  const clientIds = parseList(GOOGLE_CLIENT_IDS)
  const fetcher: typeof fetch = (input, init) => fetch(input, init)
  const now = () => new Date()
  return {
    verifiers: { google: createGoogleVerifier(clientIds) },
    serviceAccount: createServiceAccount(GOOGLE_SERVICE_ACCOUNT, fetcher, now),
    gcpProject: GCP_PROJECT_ID,
    fetch: fetcher,
    now,
    sessionSecret: SESSION_SECRET,
    googleClientId: clientIds[0],
    publicOrigins: parseList(PUBLIC_ORIGINS),
    allowedOrigins: parseList(ALLOWED_ORIGINS),
  }
}
