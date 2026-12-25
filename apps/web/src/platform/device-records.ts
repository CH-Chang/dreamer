const TABLE = 'keys'

let connection: Promise<IDBDatabase> | undefined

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

export const readRecord = <T>(name: string) => access<T | undefined>('readonly', (table) => table.get(name))

export const writeRecord = (name: string, value: unknown) => access('readwrite', (table) => table.put(value, name))

export const deleteRecord = (name: string) => access('readwrite', (table) => table.delete(name))
