import type { Artwork } from './entities'

const STALE_AFTER_MS = 30 * 60_000

export const withEffectiveStatus = (artwork: Artwork, now: Date): Artwork =>
  artwork.status === 'generating' && now.getTime() - Date.parse(artwork.created_at) >= STALE_AFTER_MS
    ? { ...artwork, status: 'failed' }
    : artwork
