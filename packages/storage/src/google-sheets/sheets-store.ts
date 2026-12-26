import { changedMeanwhile, save, stored, type Change, type EntityName, type Repository, type Store, type Stored } from '@dreamer/core'
import { createCollections } from '../memory'
import { assertUnique } from '../unique'
import type { GoogleRequest } from './client'
import { encodeField, findPendingIdentities, headersOf, readRows, sheets, sheetTitles, type Entity, type SheetTitle } from './sheets'
import { batchUpdate, prepareSpreadsheet, readTabs, toCell, updateCells, type Tab, type Tabs } from './spreadsheet'

const collections = [...new Set(sheetTitles.map((title) => sheets[title].collection))]

const keyOfChange = (change: Change) => (change.type === 'remove' ? change.key : change.entity.id)

const isStoredIn = (title: SheetTitle, change: Change) => {
  const { collection, constants = {} } = sheets[title]
  if (collection !== change.collection) return false
  return (
    change.type === 'remove' ||
    Object.entries(constants).every(([field, value]) => (change.entity as unknown as Entity)[field] === value)
  )
}

function isStored(title: SheetTitle, values: string[][], entity: Entity) {
  const stored = readRows(title, values).findLast(({ key }) => key === entity.id)
  return (
    stored !== undefined &&
    sheets[title].columns.every((column) => encodeField(column, stored.entity) === encodeField(column, entity))
  )
}

function toRequests(title: SheetTitle, tab: Tab, values: string[][], changes: Change[], known: Map<string, Entity>) {
  const { sheetId } = tab
  const { columns } = sheets[title]
  const rows = readRows(title, values)
  const headers = headersOf(values)
  const width = Math.max(0, ...values.map((row) => row.length))
  const added: string[] = values.length ? [] : columns.map(([header]) => header)
  const positionOf = (header: string) => {
    const position = headers.indexOf(header)
    if (position !== -1) return position
    if (!added.includes(header)) added.push(header)
    return width + added.indexOf(header)
  }

  const updates: object[] = []
  const appended: string[][] = []
  for (const change of changes) {
    const key = keyOfChange(change)
    const existing = rows.filter((row) => row.key === key)
    if (change.type === 'remove') {
      for (const { index } of existing) {
        const range = { sheetId, startRowIndex: index, endRowIndex: index + 1 }
        updates.push({ updateCells: { range, fields: 'userEnteredValue' } })
      }
      continue
    }

    const entity = change.entity as unknown as Entity
    const stored = existing.at(-1)
    const before = known.get(key)
    const row: string[] = []
    for (const column of columns) {
      const cell = encodeField(column, entity)
      if (!stored) {
        if (cell) row[positionOf(column[0])] = cell
      } else if (
        (column[0] === 'id' && !stored.read('id')) ||
        (cell !== encodeField(column, stored.entity) && !(before && cell === encodeField(column, before)))
      ) {
        updates.push(updateCells(sheetId, stored.index, positionOf(column[0]), [cell]))
      }
    }
    if (!stored) appended.push(Array.from(row, (cell) => cell ?? ''))
  }

  const requests: object[] = []
  if (added.length) {
    const missing = width + added.length - tab.columnCount
    if (missing > 0) requests.push({ appendDimension: { sheetId, dimension: 'COLUMNS', length: missing } })
    requests.push(updateCells(sheetId, 0, width, added))
  }
  requests.push(...updates)
  if (appended.length) {
    const appendedRows = appended.map((row) => ({ values: row.map(toCell) }))
    requests.push({ appendCells: { sheetId, rows: appendedRows, fields: 'userEnteredValue' } })
  }
  return requests
}

export function createSheetsStore(
  request: GoogleRequest,
  spreadsheetId: string,
  cacheMs = 5_000,
  usedTitles: readonly SheetTitle[] = sheetTitles,
): Store {
  let snapshot: Promise<ReturnType<typeof createCollections>> | null = null
  let expiresAt = 0
  let tabs: Promise<Tabs> | null = null
  let writes: Promise<unknown> = Promise.resolve()

  const load = async () => {
    const values = await readTabs(request, spreadsheetId, usedTitles)
    const collected = createCollections()
    collected.apply(
      usedTitles.flatMap((title, index) =>
        readRows(title, values[index]).map(({ entity }) => save(sheets[title].collection, entity as never)),
      ),
    )
    const { users, identities } = collected.repositories
    const pending = findPendingIdentities([...users.rows.values()], [...identities.rows.values()])
    collected.apply(pending.map((identity) => save('identities', identity)))
    return collected
  }

  const current = () => {
    if (!snapshot || Date.now() >= expiresAt) {
      const loading = load()
      snapshot = loading
      expiresAt = Date.now() + cacheMs
      loading.catch(() => {
        if (snapshot === loading) snapshot = null
      })
    }
    return snapshot
  }

  const repository = (collection: EntityName): Repository<Entity> => {
    const open = async () => (await current()).repositories[collection] as unknown as Repository<Entity>
    return {
      get: async (key) => (await open()).get(key),
      find: async (query) => (await open()).find(query),
      keys: async (filter) => (await open()).keys(filter),
      count: async (filter) => (await open()).count(filter),
      countBy: async (field, filter) => (await open()).countBy(field, filter),
    }
  }

  const cached = async () => snapshot?.catch(() => null)

  const readKnown = async (changes: Change[]) => {
    const store = await cached()
    const known = new Map<string, Entity>()
    if (!store) return known
    for (const change of changes) {
      const key = keyOfChange(change)
      const entity = await store.repositories[change.collection].get(key)
      if (entity) known.set(key, entity as unknown as Entity)
    }
    return known
  }

  const write = async (changes: Change[], expected: readonly Stored[] = []) => {
    const titles = usedTitles.filter((title) => changes.some((change) => isStoredIn(title, change)))
    tabs ??= prepareSpreadsheet(request, spreadsheetId, usedTitles)
    try {
      const prepared = await tabs
      const values = await readTabs(request, spreadsheetId, titles)
      const isUnchanged = expected.every(({ collection, entity }) => {
        const index = titles.findIndex((title) => isStoredIn(title, save(collection, entity)))
        return isStored(titles[index], values[index], entity as unknown as Entity)
      })
      if (!isUnchanged) {
        snapshot = null
        return false
      }
      assertUnique(changes, (collection) =>
        titles.flatMap((title, index) =>
          sheets[title].collection === collection ? readRows(title, values[index]).map(({ entity }) => entity) : [],
        ),
      )
      const requests = []
      for (const [index, title] of titles.entries()) {
        const own = changes.filter((change) => isStoredIn(title, change))
        requests.push(...toRequests(title, prepared[title], values[index], own, await readKnown(own)))
      }
      if (requests.length) await batchUpdate(request, spreadsheetId, requests)
      const saved = await cached()
      saved?.apply(changes)
      return true
    } catch (error) {
      snapshot = null
      tabs = null
      throw error
    }
  }

  const enqueue = (changes: Change[], expected?: readonly Stored[]) => {
    const run = writes.then(() => write(changes, expected))
    writes = run.catch(() => {})
    return run
  }

  return {
    ...(Object.fromEntries(collections.map((name) => [name, repository(name)])) as unknown as Omit<Store, 'commit' | 'replace'>),
    async commit(changes, expected) {
      if (!changes.length) return
      const latest = new Map(changes.map((change) => [`${change.collection} ${keyOfChange(change)}`, change]))
      if (!(await enqueue([...latest.values()], expected))) throw changedMeanwhile()
    },
    replace: (replacements, changes = []) =>
      enqueue(
        [...replacements.map(({ collection, after }) => save(collection, after)), ...changes],
        replacements.flatMap(({ collection, before }) => stored(collection, [before])),
      ),
  }
}
