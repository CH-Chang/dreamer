import { useCallback, useLayoutEffect, useState } from 'react'
import { loadMedia } from '../../shared/media/media-cache'
import { onAccountChange } from '../../stores/session'

interface Picture {
  src: string
  ratio: number
}

interface Entry {
  loading?: Promise<Picture>
  picture: Picture | null
  size: number
  users: number
}

const MAX_IDLE_BYTES = 12 * 1024 * 1024

const entries = new Map<string, Entry>()

export const thumbnailOf = (url: string) => (url.startsWith('drive://') ? `${url}?size=thumb` : url)

export const isPictureReady = (url: string) => Boolean(entries.get(url)?.picture)

const revoke = (src: string) => {
  if (src.startsWith('blob:')) URL.revokeObjectURL(src)
}

function forget(url: string, entry: Entry) {
  if (entries.get(url) === entry) entries.delete(url)
  if (entry.picture) revoke(entry.picture.src)
}

function trim() {
  const idle = [...entries].filter(([, { users, picture }]) => !users && picture)
  let total = idle.reduce((sum, [, { size }]) => sum + size, 0)
  for (const [url, entry] of idle) {
    if (total <= MAX_IDLE_BYTES) return
    forget(url, entry)
    total -= entry.size
  }
}

// An entry that left the map belongs to a previous account and goes with its last user.
function settleIdle(url: string, entry: Entry) {
  if (entry.users) return
  if (entries.get(url) === entry) trim()
  else forget(url, entry)
}

async function open(url: string, entry: Entry): Promise<Picture> {
  let src = url
  if (url.startsWith('drive://')) {
    const blob = await loadMedia(url)
    entry.size = blob.size
    src = URL.createObjectURL(blob)
  }
  const image = new Image()
  image.src = src
  try {
    await image.decode()
  } catch (error) {
    revoke(src)
    throw error
  }
  return { src, ratio: image.naturalWidth / image.naturalHeight || 1 }
}

function start(url: string): Entry {
  const entry: Entry = { picture: null, size: 0, users: 0 }
  entry.loading = open(url, entry)
  entry.loading.then(
    (picture) => {
      entry.picture = picture
      settleIdle(url, entry)
    },
    () => forget(url, entry),
  )
  return entry
}

function take(url: string): Entry {
  const entry = entries.get(url) ?? start(url)
  entries.delete(url)
  entries.set(url, entry)
  entry.users++
  return entry
}

function release(url: string, entry: Entry) {
  entry.users--
  settleIdle(url, entry)
}

onAccountChange(() => {
  for (const [url, entry] of entries) {
    if (entry.users) entries.delete(url)
    else forget(url, entry)
  }
})

interface Result {
  url: string
  picture: Picture | null
  error: unknown
}

// A picture is decoded before it is handed out, and one still kept is there on the first render.
export function usePicture(url: string | null) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result | null>(null)

  useLayoutEffect(() => {
    if (!url) return
    let cancelled = false
    const settle = (next: Result) => {
      if (!cancelled) setResult(next)
    }
    const entry = take(url)
    entry.loading!.then(
      (picture) => settle({ url, picture, error: null }),
      (error) => settle({ url, picture: null, error }),
    )
    return () => {
      cancelled = true
      setResult(null)
      release(url, entry)
    }
  }, [url, attempt])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])
  if (!url) return { picture: null, error: null, retry }
  const current = result?.url === url ? result : null
  return { picture: current?.picture ?? entries.get(url)?.picture ?? null, error: current?.error ?? null, retry }
}
