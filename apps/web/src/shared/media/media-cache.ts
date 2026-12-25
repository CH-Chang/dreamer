import { fetchServer } from '../../app/server-gateway'
import { useConnection } from '../../stores/connection'
import { onAccountChange } from '../../stores/session'
import { isDomainError } from '../errors'

type Progress = (ratio: number) => void

interface CacheEntry {
  blob: Promise<Blob>
  size: number
  listeners: Set<Progress>
}

const MAX_CACHE_BYTES = 200 * 1024 * 1024

const cache = new Map<string, CacheEntry>()

onAccountChange(() => cache.clear())

const goneListeners = new Set<(driveUrl: string) => void>()

export const onMediaGone = (listener: (driveUrl: string) => void) => void goneListeners.add(listener)

export const isGone = (error: unknown) => isDomainError(error, 'not-found') && error.reason === 'gone'

const read = async (driveUrl: string): Promise<Response> =>
  useConnection.getState().mode === 'drive'
    ? (await import('../../app/drive-session')).readDriveMedia(driveUrl)
    : fetchServer(`media/${driveUrl.replace('drive://', '')}`, { method: 'GET' })

async function download(driveUrl: string, listeners: Set<Progress>): Promise<Blob> {
  const response = await read(driveUrl)
  const total = Number(response.headers.get('Content-Length'))
  if (!total || !response.body) return response.blob()

  const reader = response.body.getReader()
  const chunks: BlobPart[] = []
  let loaded = 0
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    chunks.push(part.value as BlobPart)
    loaded += part.value.length
    listeners.forEach((listener) => listener(Math.min(1, loaded / total)))
  }
  return new Blob(chunks, { type: response.headers.get('Content-Type') ?? '' })
}

function trim() {
  let total = 0
  for (const { size } of cache.values()) total += size
  for (const [url, { size }] of cache) {
    if (total <= MAX_CACHE_BYTES) return
    if (!size) continue
    cache.delete(url)
    total -= size
  }
}

export function rememberMedia(driveUrl: string, blob: Blob) {
  cache.set(driveUrl, { blob: Promise.resolve(blob), size: blob.size, listeners: new Set() })
  trim()
}

export function loadMedia(driveUrl: string, onProgress?: Progress): Promise<Blob> {
  let entry = cache.get(driveUrl)
  if (entry) cache.delete(driveUrl)
  else {
    const listeners = new Set<Progress>()
    const started: CacheEntry = { blob: download(driveUrl, listeners), size: 0, listeners }
    entry = started
    started.blob.then(
      ({ size }) => {
        started.size = size
        trim()
      },
      (error) => {
        if (cache.get(driveUrl) === started) cache.delete(driveUrl)
        if (isGone(error)) goneListeners.forEach((listener) => listener(driveUrl.split('?')[0]))
      },
    )
  }
  cache.set(driveUrl, entry)
  if (onProgress) entry.listeners.add(onProgress)
  return entry.blob
}
