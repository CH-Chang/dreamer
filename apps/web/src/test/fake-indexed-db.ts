export function createFakeIndexedDb() {
  const records = new Map<IDBValidKey, unknown>()
  const databases: Record<string, any>[] = []
  let failures = 0

  const answer = (respond: (request: Record<string, any>) => void) => {
    const request: Record<string, any> = {}
    queueMicrotask(() => respond(request))
    return request
  }

  const createDatabase = () => {
    const database: Record<string, any> = {
      isClosed: false,
      close: () => (database.isClosed = true),
      transaction() {
        if (database.isClosed) throw new DOMException('The connection is closed', 'InvalidStateError')
        const transaction: Record<string, any> = {}
        const run = (action: () => unknown) => {
          const request = { result: action() }
          queueMicrotask(() => transaction.oncomplete())
          return request
        }
        transaction.objectStore = () => ({
          get: (key: IDBValidKey) => run(() => records.get(key)),
          put: (value: unknown, key: IDBValidKey) => run(() => void records.set(key, value)),
          delete: (key: IDBValidKey) => run(() => void records.delete(key)),
        })
        return transaction
      },
    }
    databases.push(database)
    return database
  }

  return {
    records,
    databases,
    failNextOpen: () => failures++,
    indexedDB: {
      open: () =>
        answer((request) => {
          if (failures && failures--) return request.onerror()
          request.result = createDatabase()
          request.onsuccess()
        }),
    },
  }
}
