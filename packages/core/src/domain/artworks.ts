import type { Artwork } from './entities'

const STALE_AFTER_MS = 30 * 60_000
const RESULT_KEPT_MS = 24 * 3_600_000

// Stands for the operation between accepting a run and hearing back from the AI.
export const CLAIMED = 'claimed'

export const isWaitingForVideo = ({ kind, status, operation }: Pick<Artwork, 'kind' | 'status' | 'operation'>) =>
  kind === 'video' && status === 'generating' && operation !== '' && operation !== CLAIMED

// Google keeps the result of a video, so it can still be collected after its maker left.
export const withEffectiveStatus = (artwork: Artwork, now: Date): Artwork =>
  artwork.status === 'generating' &&
  now.getTime() - Date.parse(artwork.created_at) >= (isWaitingForVideo(artwork) ? RESULT_KEPT_MS : STALE_AFTER_MS)
    ? { ...artwork, status: 'failed' }
    : artwork
