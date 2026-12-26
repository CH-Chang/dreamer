import type { AppOptions } from './app'
import { createGoogleVerifier } from './auth'
import { createServiceAccount } from './service-account'
import type { Origins } from './well-known'

export interface Environment {
  GOOGLE_CLIENT_IDS: string
  SESSION_SECRET: string
  GOOGLE_SERVICE_ACCOUNT: string
  GCP_PROJECT_ID: string
  PUBLIC_ORIGINS: string
  ALLOWED_ORIGINS?: string
  ANDROID_CERTIFICATES?: string
  SPREADSHEET_ID?: string
}

const required = ['GOOGLE_CLIENT_IDS', 'SESSION_SECRET', 'GOOGLE_SERVICE_ACCOUNT', 'GCP_PROJECT_ID', 'PUBLIC_ORIGINS'] as const

const parseList = (list = '') => list.split(',').map((item) => item.trim()).filter(Boolean)

const readCertificate = (certificate: string) => {
  const hex = certificate.replaceAll(':', '').toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error('ANDROID_CERTIFICATES must hold SHA-256 fingerprints in hex')
  return hex
}

export const readOrigins = ({ PUBLIC_ORIGINS, ALLOWED_ORIGINS, ANDROID_CERTIFICATES }: Partial<Environment>): Origins => ({
  publicOrigins: parseList(PUBLIC_ORIGINS),
  allowedOrigins: parseList(ALLOWED_ORIGINS),
  androidCertificates: parseList(ANDROID_CERTIFICATES).map(readCertificate),
})

export function readEnvironment(
  env: Partial<Environment>,
): Omit<AppOptions, 'store' | 'counters' | 'checkRate' | 'addressOf' | 'secureCookies'> {
  const missing = required.filter((name) => !env[name])
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`)

  const { GOOGLE_CLIENT_IDS, SESSION_SECRET, GOOGLE_SERVICE_ACCOUNT, GCP_PROJECT_ID } = env as Environment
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
    ...readOrigins(env),
  }
}
