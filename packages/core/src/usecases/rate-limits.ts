import { SYSTEM_SCOPE } from '../domain/artworks'
import type { RateLimit } from '../domain/entities'
import { isArtworkKind, requireCount, requireText, requireValid } from '../domain/validation'
import { remove, save } from '../ports/store'
import { findByHandle, notFound, readAuthors, requireAdmin, type Dependencies, type Viewer } from './context'

export type RateLimitInput = Pick<RateLimit, 'type' | 'scope' | 'daily_limit' | 'monthly_limit'>

export const createRateLimitUsecases = ({ store, createId, now }: Dependencies) => ({
  async list(viewer: Viewer): Promise<RateLimit[]> {
    await requireAdmin(store, viewer)
    const limits = await store.rateLimits.find({ orderBy: { field: 'scope', direction: 'asc' } })
    const authors = await readAuthors(store, limits.map(({ scope }) => scope))
    return limits.map((limit) => ({
      ...limit,
      scope: limit.scope === SYSTEM_SCOPE ? SYSTEM_SCOPE : (authors.get(limit.scope)?.handle ?? ''),
    }))
  },

  async save(viewer: Viewer, input: RateLimitInput): Promise<RateLimit> {
    await requireAdmin(store, viewer)
    const type = requireValid(input.type, isArtworkKind, '作品類型')
    const target = requireText(input.scope, '適用範圍')
    const scope = target === SYSTEM_SCOPE ? SYSTEM_SCOPE : (await findByHandle(store, target))?.id
    if (!scope) throw notFound('使用者')
    const [existing] = await store.rateLimits.find({ where: { type, scope }, limit: 1 })
    const time = now().toISOString()
    const limit: RateLimit = {
      id: existing?.id ?? createId(),
      type,
      scope,
      daily_limit: requireCount(input.daily_limit, '每日上限'),
      monthly_limit: requireCount(input.monthly_limit, '每月上限'),
      created_at: existing?.created_at ?? time,
      updated_at: time,
    }
    await store.commit([save('rateLimits', limit)])
    return { ...limit, scope: target }
  },

  async delete(viewer: Viewer, id: string): Promise<void> {
    await requireAdmin(store, viewer)
    if (!(await store.rateLimits.get(id))) throw notFound('額度設定')
    await store.commit([remove('rateLimits', id)])
  },
})
