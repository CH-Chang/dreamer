import type { ArtworkKind, ModelKind, RateLimit } from '../domain/entities'
import { SITE_SCOPE, SYSTEM_SCOPE } from '../domain/quotas'
import { isArtworkKind, isModelKind, requireCount, requireText, requireValid } from '../domain/validation'
import { remove, save } from '../ports/store'
import { findByHandle, notFound, readAuthors, requireAdmin, requireViewer, type Dependencies, type Viewer } from './context'
import { createQuotas, type SiteUsage } from './quotas'

// The limit of one person, or the default for everyone else.
export interface ArtworkLimit extends RateLimit {
  type: ArtworkKind
}

export type RateLimitInput = Pick<ArtworkLimit, 'type' | 'scope' | 'daily_limit' | 'monthly_limit'>
export type SiteLimitInput = Pick<RateLimit, 'daily_limit' | 'monthly_limit'>

export function createRateLimitUsecases(dependencies: Dependencies) {
  const { store, createId, now } = dependencies
  const quotas = createQuotas(dependencies)

  const put = async <T extends ModelKind>(input: Pick<RateLimit, 'scope' | 'daily_limit' | 'monthly_limit'> & { type: T }) => {
    const { type, scope } = input
    const [existing] = await store.rateLimits.find({ where: { type, scope }, limit: 1 })
    const time = now().toISOString()
    const limit = { ...input, id: existing?.id ?? createId(), created_at: existing?.created_at ?? time, updated_at: time }
    await store.commit([save('rateLimits', limit)])
    return limit
  }

  return {
    async list(viewer: Viewer): Promise<ArtworkLimit[]> {
      await requireAdmin(store, viewer)
      const found = await store.rateLimits.find({ orderBy: { field: 'scope', direction: 'asc' } })
      const limits = found.filter((limit): limit is ArtworkLimit => limit.scope !== SITE_SCOPE)
      const authors = await readAuthors(store, limits.map(({ scope }) => scope))
      return limits.map((limit) => ({
        ...limit,
        scope: limit.scope === SYSTEM_SCOPE ? SYSTEM_SCOPE : (authors.get(limit.scope)?.handle ?? ''),
      }))
    },

    async save(viewer: Viewer, input: RateLimitInput): Promise<ArtworkLimit> {
      await requireAdmin(store, viewer)
      const type = requireValid(input.type, isArtworkKind, '作品類型')
      const target = requireText(input.scope, '適用範圍')
      const scope = target === SYSTEM_SCOPE ? SYSTEM_SCOPE : (await findByHandle(store, target))?.id
      if (!scope) throw notFound('使用者')
      const daily_limit = requireCount(input.daily_limit, '每日上限')
      const monthly_limit = requireCount(input.monthly_limit, '每月上限')
      return { ...(await put({ type, scope, daily_limit, monthly_limit })), scope: target }
    },

    async delete(viewer: Viewer, id: string): Promise<void> {
      await requireAdmin(store, viewer)
      if (!(await store.rateLimits.get(id))) throw notFound('額度設定')
      await store.commit([remove('rateLimits', id)])
    },

    async listSite(viewer: Viewer): Promise<SiteUsage[]> {
      await requireAdmin(store, viewer)
      return quotas.siteUsage()
    },

    async saveSite(viewer: Viewer, kind: ModelKind, input: SiteLimitInput): Promise<SiteUsage[]> {
      await requireAdmin(store, viewer)
      const type = requireValid(kind, isModelKind, 'AI 用途')
      const daily_limit = requireCount(input.daily_limit, '每日上限')
      const monthly_limit = requireCount(input.monthly_limit, '每月上限')
      await put({ type, scope: SITE_SCOPE, daily_limit, monthly_limit })
      return quotas.siteUsage()
    },

    takeText: (viewer: Viewer): Promise<void> => quotas.takeText(requireViewer(viewer)),
  }
}
