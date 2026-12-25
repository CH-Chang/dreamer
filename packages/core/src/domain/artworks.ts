import { remove, save, type Change } from '../ports/store'
import type { Artwork, ArtworkKind, RateLimit } from './entities'

const STALE_AFTER_MS = 30 * 60_000
const TAIPEI_OFFSET_MS = 8 * 60 * 60_000

export const SYSTEM_SCOPE = 'system'

export const DEFAULT_LIMITS: Record<ArtworkKind, Pick<RateLimit, 'daily_limit' | 'monthly_limit'>> = {
  video: { daily_limit: 5, monthly_limit: 30 },
  comic: { daily_limit: 10, monthly_limit: 60 },
}

export const withEffectiveStatus = (artwork: Artwork, now: Date): Artwork =>
  artwork.status === 'generating' && now.getTime() - Date.parse(artwork.created_at) >= STALE_AFTER_MS
    ? { ...artwork, status: 'failed' }
    : artwork

export const isCharged = ({ mode, status, operation }: Artwork) =>
  mode === 'system' && (status !== 'failed' || operation !== '')

export function detachArtworks(artworks: Artwork[], monthStart: string, user_id?: string): Change[] {
  const isKept = (artwork: Artwork) => isCharged(artwork) && artwork.created_at >= monthStart
  return [
    ...artworks
      .filter(isKept)
      .map((artwork) => save('artworks', { ...artwork, user_id: user_id ?? artwork.user_id, dream_id: '', url: '' })),
    ...artworks.filter((artwork) => !isKept(artwork)).map(({ id }) => remove('artworks', id)),
  ]
}

export function quotaWindow(now: Date): { day: string; month: string } {
  const local = new Date(now.getTime() + TAIPEI_OFFSET_MS)
  const startOf = (date: number) =>
    new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), date) - TAIPEI_OFFSET_MS).toISOString()
  return { day: startOf(local.getUTCDate()), month: startOf(1) }
}
