import type { ArtworkKind, ModelKind, RateLimit } from './entities'

const TAIPEI_OFFSET_MS = 8 * 60 * 60_000

export const SYSTEM_SCOPE = 'system'
// No handle can look like this.
export const SITE_SCOPE = '*'

export const DEFAULT_LIMITS: Record<ArtworkKind, Pick<RateLimit, 'daily_limit' | 'monthly_limit'>> = {
  video: { daily_limit: 5, monthly_limit: 30 },
  comic: { daily_limit: 10, monthly_limit: 60 },
}

export const SITE_LIMITS: Record<ModelKind, number> = { comic: 30, video: 10, text: 500 }

export const TEXT_DAILY_LIMIT = 20

export interface Period {
  name: string
  endsAt: number
}

export function quotaPeriods(now: Date): { day: Period; month: Period } {
  const local = new Date(now.getTime() + TAIPEI_OFFSET_MS)
  const name = local.toISOString()
  const startOf = (month: number, date: number) => Date.UTC(local.getUTCFullYear(), month, date) - TAIPEI_OFFSET_MS
  return {
    day: { name: name.slice(0, 10), endsAt: startOf(local.getUTCMonth(), local.getUTCDate() + 1) },
    month: { name: name.slice(0, 7), endsAt: startOf(local.getUTCMonth() + 1, 1) },
  }
}
