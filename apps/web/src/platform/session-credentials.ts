import type { User } from '@dreamer/core'
import { importSigningKey } from '@dreamer/core/signing'
import { deleteRecord, readRecord, writeRecord } from './device-records'
import { deviceSession } from './native/device-session'

export interface IssuedCredentials {
  server?: string
  signingKey: string
  token?: string
}

export interface Credentials {
  userId: string
  server?: string
  // Absent when the device keeps the key and signs.
  signingKey?: CryptoKey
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
      const shared = await deviceSession.read()
      const own = await readRecord<Credentials>(RECORD).catch((error) => {
        if (!shared) throw error
      })
      // A record of its own is for another server, or from before the session was shared.
      inMemory = (shared && (!own || own.server === shared.server) ? shared : own) ?? null
    } catch {}
    return inMemory
  },

  async save(user: User, issued: IssuedCredentials) {
    if (await deviceSession.save(user, issued)) {
      await deleteRecord(RECORD).catch(() => undefined)
      return
    }
    const { server, signingKey, token } = issued
    const credentials = { userId: user.id, server, signingKey: await importSigningKey(signingKey), token, issuedAt: Date.now() }
    inMemory = credentials
    await writeRecord(RECORD, credentials).catch(() => undefined)
  },

  async clear() {
    const isShared = inMemory && !inMemory.signingKey
    inMemory = null
    if (isShared) await deviceSession.clear()
    await deleteRecord(RECORD).catch(() => undefined)
  },
}
