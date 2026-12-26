import type { ArtworkKind, ModelKind, RateLimit } from './entities'

const TAIPEI_OFFSET_MS = 8 * 60 * 60_000

export const SYSTEM_SCOPE = 'system'
// No handle can look like this.
export const SITE_SCOPE = '*'

export type LimitAmounts = Pick<RateLimit, 'daily_limit' | 'monthly_limit'>

export const DEFAULT_LIMITS: Record<ArtworkKind, LimitAmounts> = {
  video: { daily_limit: 5, monthly_limit: 30 },
  comic: { daily_limit: 10, monthly_limit: 60 },
}

export const SITE_LIMITS: Record<ModelKind, LimitAmounts> = {
  comic: { daily_limit: 30, monthly_limit: 300 },
  video: { daily_limit: 10, monthly_limit: 100 },
  text: { daily_limit: 500, monthly_limit: 5000 },
}

export const TEXT_DAILY_LIMIT = 20
export const STRANGER_DAILY_LIMIT = 20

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
