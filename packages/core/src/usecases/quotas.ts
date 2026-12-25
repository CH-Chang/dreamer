import type { ArtworkKind, ModelKind, RateLimit } from '../domain/entities'
import { DomainError } from '../domain/errors'
import {
  DEFAULT_LIMITS,
  quotaPeriods,
  SITE_LIMITS,
  SITE_SCOPE,
  SYSTEM_SCOPE,
  TEXT_DAILY_LIMIT,
  type LimitAmounts,
  type Period,
} from '../domain/quotas'
import type { Slot } from '../ports/counters'
import type { Dependencies } from './context'

export interface Usage extends Pick<RateLimit, 'daily_limit' | 'monthly_limit'> {
  daily: number
  monthly: number
}

export interface SiteUsage extends Usage {
  type: ModelKind
}

interface PlannedSlot extends Slot {
  refusal: string
}

const slotId = (type: ModelKind, scope: string, period: Period) => `${type}:${scope}:${period.name}`

export function createQuotas({ store, counters, now }: Dependencies) {
  const readLimits = async (type: ModelKind, userId: string) => {
    const limits = await store.rateLimits.find({ where: { type, scope: [userId, SYSTEM_SCOPE, SITE_SCOPE] } })
    const limitOf = (scope: string) => limits.find((limit) => limit.scope === scope)
    return {
      site: limitOf(SITE_SCOPE) ?? SITE_LIMITS[type],
      personal: limitOf(userId) ?? limitOf(SYSTEM_SCOPE),
    }
  }

  const siteSlots = (type: ModelKind, { daily_limit, monthly_limit }: LimitAmounts): [PlannedSlot, PlannedSlot] => {
    const { day, month } = quotaPeriods(now())
    return [
      {
        id: slotId(type, SITE_SCOPE, day),
        limit: daily_limit,
        expiresAt: day.endsAt,
        refusal: daily_limit ? '今天全站的 AI 額度用完了，明天再來' : '全站的 AI 目前暫停使用',
      },
      {
        id: slotId(type, SITE_SCOPE, month),
        limit: monthly_limit,
        expiresAt: month.endsAt,
        refusal: monthly_limit ? '本月全站的 AI 額度用完了，下個月再來' : '全站的 AI 目前暫停使用',
      },
    ]
  }

  const planText = async (userId: string): Promise<PlannedSlot[]> => {
    const { day } = quotaPeriods(now())
    const { site } = await readLimits('text', userId)
    const id = slotId('text', userId, day)
    return [
      { id, limit: TEXT_DAILY_LIMIT, expiresAt: day.endsAt, refusal: '今日的 AI 文字額度已用完' },
      ...siteSlots('text', site),
    ]
  }

  const planArtwork = async (userId: string, kind: ArtworkKind): Promise<PlannedSlot[]> => {
    const { day, month } = quotaPeriods(now())
    const { site, personal = DEFAULT_LIMITS[kind] } = await readLimits(kind, userId)
    const { daily_limit, monthly_limit } = personal
    return [
      { id: slotId(kind, userId, day), limit: daily_limit, expiresAt: day.endsAt, refusal: '今日生成額度已用完' },
      { id: slotId(kind, userId, month), limit: monthly_limit, expiresAt: month.endsAt, refusal: '本月生成額度已用完' },
      ...siteSlots(kind, site),
    ]
  }

  const readCounts = async (slots: Slot[]) => {
    const counts = await counters.read(...slots.map(({ id }) => id))
    return slots.map(({ id }) => counts.get(id) ?? 0)
  }

  const requireRoom = async (slots: PlannedSlot[]) => {
    const counts = await readCounts(slots)
    const full = slots.find(({ limit }, index) => counts[index] >= limit)
    if (full) throw new DomainError('quota', full.refusal)
  }

  const take = async (slots: PlannedSlot[]) => {
    if (await counters.take(...slots)) return () => counters.giveBack(...slots.map(({ id }) => id))
    await requireRoom(slots)
    throw new DomainError('conflict', 'AI 額度剛剛有變動，請再試一次')
  }

  return {
    async requireArtworkRoom(userId: string, kind: ArtworkKind): Promise<void> {
      await requireRoom(await planArtwork(userId, kind))
    },

    // Resolves to a function that gives the slots back.
    takeArtwork: async (userId: string, kind: ArtworkKind) => take(await planArtwork(userId, kind)),

    async takeText(userId: string): Promise<void> {
      await take(await planText(userId))
    },

    async usage(userId: string, kind: ArtworkKind): Promise<Usage> {
      const slots = await planArtwork(userId, kind)
      const [daily, monthly] = await readCounts(slots)
      return { daily, monthly, daily_limit: slots[0].limit, monthly_limit: slots[1].limit }
    },

    async siteUsage(): Promise<SiteUsage[]> {
      const limits = await store.rateLimits.find({ where: { scope: SITE_SCOPE } })
      const entries = (['comic', 'video', 'text'] as const).map((type) => ({
        type,
        slots: siteSlots(type, limits.find((limit) => limit.type === type) ?? SITE_LIMITS[type]),
      }))
      const counts = await readCounts(entries.flatMap(({ slots }) => slots))
      return entries.map(({ type, slots: [day, month] }, index) => ({
        type,
        daily: counts[index * 2],
        monthly: counts[index * 2 + 1],
        daily_limit: day.limit,
        monthly_limit: month.limit,
      }))
    },
  }
}
