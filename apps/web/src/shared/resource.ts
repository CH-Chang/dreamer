import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'
import { onAccountChange } from '../stores/session'

interface Snapshot<T> {
  data: T | undefined
  error: unknown
  loading: boolean
}

export interface Resource<T> extends Snapshot<T> {
  reload: () => void
}

interface Entry {
  snapshot: Snapshot<unknown>
  load: (() => Promise<unknown>) | null
  request: number
  loadedAt: number
  listeners: Set<() => void>
}

const FRESH_MS = 30_000
const WAITING: Snapshot<never> = { data: undefined, error: null, loading: true }
const ABSENT: Snapshot<never> = { ...WAITING, loading: false }

const entries = new Map<string, Entry>()

function entryOf(key: string): Entry {
  let entry = entries.get(key)
  if (!entry) {
    entry = { snapshot: WAITING, load: null, request: 0, loadedAt: 0, listeners: new Set() }
    entries.set(key, entry)
  }
  return entry
}

function publish(entry: Entry, change: Partial<Snapshot<unknown>>) {
  entry.snapshot = { ...entry.snapshot, ...change }
  entry.listeners.forEach((listener) => listener())
}

async function start(entry: Entry) {
  const request = ++entry.request
  publish(entry, { loading: true, error: null })
  try {
    const data = await entry.load!()
    if (request !== entry.request) return
    entry.loadedAt = Date.now()
    publish(entry, { data, loading: false })
  } catch (error) {
    if (request === entry.request) publish(entry, { error, loading: false })
  }
}

// The key must name everything `load` depends on besides the signed-in account.
export function useResource<T>(key: string | null, load: () => Promise<T>): Resource<T> {
  const latestLoad = useRef(load)

  const subscribe = useCallback(
    (listener: () => void) => {
      if (!key) return () => {}
      const { listeners } = entryOf(key)
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    [key],
  )
  const snapshot = useSyncExternalStore(subscribe, () => (key ? entryOf(key).snapshot : ABSENT)) as Snapshot<T>

  useEffect(() => {
    latestLoad.current = load
  })

  useEffect(() => {
    if (!key) return
    const entry = entryOf(key)
    const pending = entry.load !== null && entry.snapshot.loading
    entry.load = latestLoad.current
    if (!pending && Date.now() - entry.loadedAt > FRESH_MS) void start(entry)
  }, [key])

  const reload = useCallback(() => {
    if (key) void start(entryOf(key))
  }, [key])

  return { ...snapshot, reload }
}

// A response already on its way is older than the change, so it is dropped and asked for again.
export function changeResource<T>(key: string, change: (data: T) => T) {
  const entry = entries.get(key)
  if (!entry) return
  const { data, loading } = entry.snapshot as Snapshot<T>
  if (data !== undefined) publish(entry, { data: change(data) })
  if (loading && entry.load) void start(entry)
}

// Lists on screen keep their rows, the others load again when they open.
export function changeResources<T>(prefix: string, change: (data: T) => T) {
  for (const [key, entry] of entries) {
    if (!key.startsWith(prefix)) continue
    if (entry.listeners.size) changeResource(key, change)
    else entries.delete(key)
  }
}

export function setResource<T>(key: string, data: T) {
  const entry = entryOf(key)
  entry.request++
  entry.loadedAt = Date.now()
  publish(entry, { data, error: null, loading: false })
}

export function refreshResources(...prefixes: string[]) {
  for (const [key, entry] of entries) {
    if (!prefixes.some((prefix) => key.startsWith(prefix))) continue
    if (entry.listeners.size && entry.load) void start(entry)
    else entries.delete(key)
  }
}

onAccountChange(() => {
  const cleared = [...entries].map(([key, entry]) => {
    entry.request++
    entry.loadedAt = 0
    publish(entry, WAITING)
    return { key, entry, request: entry.request }
  })
  // Pages of the previous account unmount first, so only what is still shown loads again.
  setTimeout(() => {
    for (const { key, entry, request } of cleared) {
      if (entry.request !== request) continue
      if (entry.listeners.size && entry.load) void start(entry)
      else entries.delete(key)
    }
  })
})
