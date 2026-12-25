import { withEffectiveStatus } from '../domain/artworks'
import type { AiMode, Artwork, ArtworkKind } from '../domain/entities'
import { DomainError } from '../domain/errors'
import { fitChoice } from '../domain/models'
import { artworkPrompt } from '../domain/prompts'
import { isAiMode, isArtworkKind, isDriveUrl, isGcpProject, requireText, requireValid } from '../domain/validation'
import { save } from '../ports/store'
import {
  canViewDream,
  forbidden,
  notFound,
  requireOwnDream,
  requireUser,
  requireViewableDream,
  requireViewer,
  type Dependencies,
  type Viewer,
} from './context'
import { createQuotas, type Usage } from './quotas'

export interface ArtworkInput {
  dreamId: string
  kind: ArtworkKind
  mode: AiMode
  withCharacter: boolean
  // The own mode runs on an API key, which stays on the device of the person.
  withKey?: boolean
}

export interface ArtworkView extends Omit<Artwork, 'user_id'> {
  is_mine: boolean
}

const CLAIMED = 'claimed'
const MAX_PER_DREAM = 30

export function toArtworkView(artwork: Artwork, viewer: Viewer, time: Date): ArtworkView {
  const { user_id, ...rest } = withEffectiveStatus(artwork, time)
  const is_mine = user_id === viewer
  return { ...rest, operation: is_mine ? rest.operation : '', is_mine }
}

export interface ClaimedRun {
  artwork: Artwork
  prompt: string
  // Ends a run that never reached the AI and returns its quota.
  release: () => Promise<void>
}

export function createArtworkUsecases(dependencies: Dependencies) {
  const { store, createId, now } = dependencies
  const quotas = createQuotas(dependencies)

  const requireOwn = async (viewer: Viewer, id: string): Promise<Artwork> => {
    const userId = requireViewer(viewer)
    const artwork = await store.artworks.get(id)
    if (!artwork?.dream_id) throw notFound('作品')
    if (artwork.user_id !== userId) {
      await requireViewableDream(store, userId, artwork.dream_id, '作品')
      throw forbidden()
    }
    return artwork
  }

  const requireRun = async (viewer: Viewer, id: string, mode: AiMode): Promise<Artwork> => {
    const artwork = withEffectiveStatus(await requireOwn(viewer, id), now())
    if (artwork.mode !== mode) throw new DomainError('invalid', '此作品的 AI 模式不支援此操作')
    if (artwork.status !== 'generating') throw new DomainError('conflict', '此作品已結束生成')
    return artwork
  }

  const change = async (artwork: Artwork, fields: Partial<Artwork>): Promise<Artwork> => {
    const updated = { ...artwork, ...fields, updated_at: now().toISOString() }
    if (!(await store.replace('artworks', artwork, updated))) {
      throw new DomainError('conflict', '此作品的狀態剛剛改變，請重新整理')
    }
    return updated
  }

  const end = async (viewer: Viewer, id: string, fields: Partial<Artwork>): Promise<ArtworkView> => {
    const artwork = await requireOwn(viewer, id)
    if (artwork.status !== 'generating') throw new DomainError('conflict', '此作品已結束生成')
    return toArtworkView(await change(artwork, fields), viewer, now())
  }

  const find = async (viewer: Viewer, where: { dream_id: string } | { user_id: string }): Promise<ArtworkView[]> => {
    const artworks = await store.artworks.find({ where, orderBy: { field: 'created_at', direction: 'desc' } })
    const time = now()
    return artworks.filter((artwork) => artwork.dream_id).map((artwork) => toArtworkView(artwork, viewer, time))
  }

  const isUsedByOthers = async (url: string, viewer: Viewer) => {
    const [artworks, users] = await Promise.all([
      store.artworks.find({ where: { url } }),
      store.users.keys({ where: { avatar_url: url } }),
    ])
    return artworks.some(({ user_id }) => user_id !== viewer) || users.some((id) => id !== viewer)
  }

  return {
    async list(viewer: Viewer, dreamId: string): Promise<ArtworkView[]> {
      await requireViewableDream(store, viewer, dreamId)
      return find(viewer, { dream_id: dreamId })
    },

    listMine: async (viewer: Viewer): Promise<ArtworkView[]> => find(viewer, { user_id: requireViewer(viewer) }),

    async begin(viewer: Viewer, input: ArtworkInput): Promise<ArtworkView> {
      const user = await requireUser(store, viewer)
      const kind = requireValid(input.kind, isArtworkKind, '作品類型')
      const mode = requireValid(input.mode, isAiMode, 'AI 模式')
      const dream = await requireOwnDream(store, viewer, input.dreamId)
      const withKey = mode === 'custom' && input.withKey === true
      if (mode === 'custom') {
        if (!withKey && !isGcpProject(user.custom_gcp_project_id)) {
          throw new DomainError('invalid', '自訂模式需要先設定 GCP 專案或金鑰')
        }
      } else {
        await quotas.requireArtworkRoom(user.id, kind)
      }
      const kept = await store.artworks.count({ where: { dream_id: dream.id, status: ['done', 'generating'] } })
      if (kept >= MAX_PER_DREAM) throw new DomainError('invalid', `一個夢最多 ${MAX_PER_DREAM} 個作品`)
      const startedAt = now()
      const time = startedAt.toISOString()
      const artwork: Artwork = {
        id: createId(),
        dream_id: dream.id,
        user_id: user.id,
        kind,
        status: 'generating',
        url: '',
        mode,
        operation: '',
        with_character: Boolean(input.withCharacter),
        ...fitChoice(kind, await store.settings.get(kind), withKey),
        created_at: time,
        updated_at: time,
      }
      await store.commit([save('artworks', artwork)])
      return toArtworkView(artwork, viewer, startedAt)
    },

    async finish(viewer: Viewer, id: string, url: string): Promise<ArtworkView> {
      requireValid(url, isDriveUrl, '檔案位置')
      if (await isUsedByOthers(url, requireViewer(viewer))) throw new DomainError('forbidden', '這個檔案已被其他人使用')
      return end(viewer, id, { status: 'done', url })
    },

    fail: (viewer: Viewer, id: string): Promise<ArtworkView> => end(viewer, id, { status: 'failed' }),

    usage: async (viewer: Viewer, kind: ArtworkKind): Promise<Usage> =>
      quotas.usage(requireViewer(viewer), requireValid(kind, isArtworkKind, '作品類型')),

    async claim(viewer: Viewer, id: string): Promise<ClaimedRun> {
      const { id: userId, language } = await requireUser(store, viewer)
      const artwork = await requireRun(viewer, id, 'system')
      if (artwork.operation) throw new DomainError('conflict', '此作品已開始生成')
      const { description } = await requireOwnDream(store, viewer, artwork.dream_id)
      const giveBack = await quotas.takeArtwork(userId, artwork.kind)
      try {
        return {
          artwork: await change(artwork, { operation: CLAIMED }),
          prompt: artworkPrompt(artwork.kind, description, language),
          async release() {
            await giveBack()
            await end(viewer, id, { status: 'failed', operation: '' })
          },
        }
      } catch (error) {
        await giveBack()
        throw error
      }
    },

    async setOperation(viewer: Viewer, id: string, operation: string): Promise<void> {
      const artwork = await requireRun(viewer, id, 'custom')
      if (artwork.operation) throw new DomainError('conflict', '此作品已開始生成')
      await change(artwork, { operation: requireText(operation, '生成進度') })
    },

    async setSystemOperation(viewer: Viewer, id: string, operation: string): Promise<void> {
      const artwork = await requireRun(viewer, id, 'system')
      if (artwork.operation !== CLAIMED) throw new DomainError('conflict', '此作品無法更新生成進度')
      await change(artwork, { operation: requireText(operation, '生成進度') })
    },

    async getOperation(viewer: Viewer, id: string): Promise<Pick<Artwork, 'model' | 'operation'>> {
      const { model, operation } = await requireRun(viewer, id, 'system')
      if (!operation || operation === CLAIMED) throw new DomainError('conflict', '此作品尚未開始生成')
      return { model, operation }
    },

    async canView(viewer: Viewer, driveUrl: string): Promise<boolean> {
      if (!isDriveUrl(driveUrl)) return false
      const artworks = await store.artworks.find({ where: { url: driveUrl } })
      if (!artworks.length) return (await store.users.find({ where: { avatar_url: driveUrl }, limit: 1 })).length > 0
      const ids = [...new Set(artworks.map((artwork) => artwork.dream_id))]
      const dreams = await store.dreams.find({ where: { id: ids } })
      // Every link must be viewable, or linking a private file from a public dream would expose it.
      return dreams.length === ids.length && dreams.every((dream) => canViewDream(viewer, dream))
    },
  }
}
