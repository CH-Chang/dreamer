const RELEASE_URL = 'https://api.github.com/repos/CH-Chang/dreamer/releases/latest'

export interface ReleaseUpdate {
  version: string
  url: string
}

export type UpdateCheck =
  | { status: 'update'; update: ReleaseUpdate }
  | { status: 'up-to-date' }
  | { status: 'error' }

interface ReleaseAsset {
  name?: string
  browser_download_url?: string
}

interface ReleasePayload {
  tag_name?: string
  assets?: ReleaseAsset[]
}

function parseVersion(value: string): number[] | null {
  const core = value.trim().replace(/^v/i, '').split(/[-+]/)[0]
  if (!core || !/^\d+(?:\.\d+)*$/.test(core)) return null
  return core.split('.').map(Number)
}

export function isNewerVersion(latest: string, current: string): boolean {
  const next = parseVersion(latest)
  const mine = parseVersion(current)
  if (!next || !mine) return false
  const length = Math.max(next.length, mine.length)
  for (let i = 0; i < length; i++) {
    const diff = (next[i] ?? 0) - (mine[i] ?? 0)
    if (diff !== 0) return diff > 0
  }
  return false
}

export function isAllowedDownloadUrl(value: string): boolean {
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase()
    if (url.protocol !== 'https:') return false
    if (host.endsWith('.githubusercontent.com')) return true
    return host === 'github.com' && url.pathname.startsWith('/CH-Chang/dreamer/releases/download/')
  } catch {
    return false
  }
}

export async function checkForUpdate(currentVersion: string, signal?: AbortSignal): Promise<UpdateCheck> {
  try {
    const response = await fetch(RELEASE_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal,
    })
    if (!response.ok) return { status: 'error' }
    const data = (await response.json()) as ReleasePayload
    const version = data.tag_name?.trim()
    if (!version) return { status: 'error' }
    if (!isNewerVersion(version, currentVersion)) return { status: 'up-to-date' }
    const asset = data.assets?.find(
      (item) =>
        item.name?.toLowerCase().endsWith('.apk') &&
        !item.name.toLowerCase().includes('debug') &&
        !!item.browser_download_url &&
        isAllowedDownloadUrl(item.browser_download_url),
    )
    if (!asset?.browser_download_url) return { status: 'error' }
    return { status: 'update', update: { version, url: asset.browser_download_url } }
  } catch {
    return { status: 'error' }
  }
}
