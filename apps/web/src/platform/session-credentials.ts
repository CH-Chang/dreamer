import { importSigningKey } from '@dreamer/core/signing'
import { deleteRecord, readRecord, writeRecord } from './device-records'

export interface IssuedCredentials {
  server?: string
  signingKey: string
  token?: string
}

export interface Credentials {
  userId: string
  server?: string
  signingKey: CryptoKey
  token?: string
  issuedAt: number
}

const RECORD = 'session'

// Null when signed out, undefined while nothing could be read yet.
let inMemory: Credentials | null | undefined

export const sessionCredentials = {
  // Where the browser blocks IndexedDB the session lasts until the page closes.
  async read(): Promise<Credentials | null | undefined> {
    try {
      inMemory = (await readRecord<Credentials>(RECORD)) ?? null
    } catch {}
    return inMemory
  },

  async save(userId: string, { server, signingKey, token }: IssuedCredentials) {
    const credentials = { userId, server, signingKey: await importSigningKey(signingKey), token, issuedAt: Date.now() }
    inMemory = credentials
    await writeRecord(RECORD, credentials).catch(() => undefined)
  },

  async clear() {
    inMemory = null
    await deleteRecord(RECORD).catch(() => undefined)
  },
}
