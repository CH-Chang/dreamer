import { importSigningKey } from '@dreamer/core/signing'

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

const TABLE = 'keys'
const RECORD = 'session'

let connection: Promise<IDBDatabase> | undefined
// Null when signed out, undefined while nothing could be read yet.
let inMemory: Credentials | null | undefined

const forgetConnection = () => {
  connection = undefined
}

const connect = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('dreamer-session', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(TABLE)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      database.onclose = forgetConnection
      database.onversionchange = () => {
        database.close()
        forgetConnection()
      }
      resolve(database)
    }
  })

type Run<T> = (table: IDBObjectStore) => IDBRequest<T>

async function attempt<T>(mode: IDBTransactionMode, run: Run<T>): Promise<T> {
  try {
    const database = await (connection ??= connect())
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(TABLE, mode)
      const request = run(transaction.objectStore(TABLE))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error)
    })
  } catch (error) {
    forgetConnection()
    throw error
  }
}

const access = <T>(mode: IDBTransactionMode, run: Run<T>) => attempt(mode, run).catch(() => attempt(mode, run))

export const sessionCredentials = {
  // Where the browser blocks IndexedDB the session lasts until the page closes.
  async read(): Promise<Credentials | null | undefined> {
    try {
      inMemory = (await access<Credentials | undefined>('readonly', (table) => table.get(RECORD))) ?? null
    } catch {}
    return inMemory
  },

  async save(userId: string, { server, signingKey, token }: IssuedCredentials) {
    const credentials = { userId, server, signingKey: await importSigningKey(signingKey), token, issuedAt: Date.now() }
    inMemory = credentials
    await access('readwrite', (table) => table.put(credentials, RECORD)).catch(() => undefined)
  },

  async clear() {
    inMemory = null
    await access('readwrite', (table) => table.delete(RECORD)).catch(() => undefined)
  },
}
