import { fitChanges } from '../domain/edit-log'
import type { Dream, EditLog } from '../domain/entities'
import {
  applyPatch,
  isDreamKind,
  isVisibility,
  requireDate,
  requirePastDate,
  requireString,
  requireText,
  requireTexts,
  requireValid,
  type Validators,
} from '../domain/validation'
import { remove, save } from '../ports/store'
import { toArtworkView, type ArtworkView } from './artworks'
import {
  notFound,
  readAuthors,
  readHiddenIds,
  requireOwnDream,
  requireUser,
  requireViewableDream,
  requireViewer,
  type Dependencies,
  type PublicAuthor,
  type Viewer,
} from './context'
import { createMatchTraits } from './match-traits'
import { findPage, type Page } from './paging'
import { findPerson } from './people'

type EditableFields = Pick<Dream, 'kind' | 'title' | 'title_candidates' | 'description' | 'tags' | 'visibility'>

export type DreamPatch = Partial<EditableFields>

export type DreamInput = Pick<Dream, 'date' | 'description'> & DreamPatch

export interface DreamView extends Omit<Dream, 'user_id'> {
  is_mine: boolean
}

export interface AuthoredDream extends DreamView {
  author: PublicAuthor | null
}

export interface FeedItem extends AuthoredDream {
  artworks: ArtworkView[]
  comment_count: number
}

export type FeedPage = Page<FeedItem>

export interface FeedOptions {
  following?: boolean
}

const FEED_PAGE_SIZE = 10
const MAX_FEED_SOURCES = 1_000

export const toDreamView = ({ user_id, ...rest }: Dream, viewer: Viewer): DreamView => ({
  ...rest,
  is_mine: user_id === viewer,
})

const validators: Required<Validators<EditableFields>> = {
  kind: (value) => requireValid(value, isDreamKind, '睡眠類型'),
  title: (value) => requireString(value, '標題'),
  title_candidates: (value) => requireTexts(value, '候選標題'),
  description: (value) => requireText(value, '夢境內容'),
  tags: (value) => requireTexts(value, '標籤'),
  visibility: (value) => requireValid(value, isVisibility, '公開設定'),
}

const toText = (value: string | string[]) => (typeof value === 'string' ? value : JSON.stringify(value))

function changesBetween(before: Dream, after: Dream): EditLog['changes'] {
  const changes: EditLog['changes'] = {}
  for (const field of Object.keys(validators) as (keyof EditableFields)[]) {
    const from = toText(before[field])
    const to = toText(after[field])
    if (from !== to) changes[field] = { from, to }
  }
  return changes
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

const byTime = (a: Dream, b: Dream) => compare(a.date, b.date) || compare(a.created_at, b.created_at)

export function createDreamUsecases(dependencies: Dependencies) {
  const { store, createId, now } = dependencies
  const { refreshLater } = createMatchTraits(dependencies)

  const listPage = async (
    viewer: Viewer,
    user_id: string | string[] | undefined,
    hiddenIds: string[],
    cursor?: string | null,
  ): Promise<FeedPage> => {
    const without = { field: 'user_id', values: hiddenIds } as const
    const where = { visibility: 'public', user_id } as const
    const { items: dreams, nextCursor } = await findPage(store.dreams, { where, without }, 'created_at', FEED_PAGE_SIZE, cursor)
    if (!dreams.length) return { items: [], nextCursor }
    const dream_id = dreams.map((dream) => dream.id)
    const [authors, artworks, commentCounts] = await Promise.all([
      readAuthors(store, dreams.map((dream) => dream.user_id)),
      store.artworks.find({
        where: { dream_id, status: ['done', 'generating'] },
        orderBy: { field: 'created_at', direction: 'desc' },
      }),
      // Comments cleared by a deleted account have an empty user_id.
      store.comments.countBy('dream_id', { where: { dream_id }, range: { field: 'user_id', from: ' ' }, without }),
    ])
    const time = now()
    return {
      items: dreams.map((dream) => ({
        ...toDreamView(dream, viewer),
        author: authors.get(dream.user_id) ?? null,
        artworks: artworks
          .filter((artwork) => artwork.dream_id === dream.id)
          .map((artwork) => toArtworkView(artwork, viewer, time)),
        comment_count: commentCounts.get(dream.id) ?? 0,
      })),
      nextCursor,
    }
  }

  return {
    async listMonth(viewer: Viewer, year: number, month: number): Promise<DreamView[]> {
      const user_id = requireViewer(viewer)
      const prefix = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`
      const dreams = await store.dreams.find({
        where: { user_id },
        range: { field: 'date', from: requireDate(`${prefix}-01`), to: `${prefix}-31` },
      })
      return dreams.sort(byTime).map((dream) => toDreamView(dream, viewer))
    },

    async listAll(viewer: Viewer): Promise<DreamView[]> {
      const dreams = await store.dreams.find({ where: { user_id: requireViewer(viewer) } })
      return dreams.sort((a, b) => byTime(b, a)).map((dream) => toDreamView(dream, viewer))
    },

    async get(viewer: Viewer, id: string): Promise<AuthoredDream> {
      const dream = await requireViewableDream(store, viewer, id)
      const authors = await readAuthors(store, [dream.user_id])
      return { ...toDreamView(dream, viewer), author: authors.get(dream.user_id) ?? null }
    },

    async feed(viewer: Viewer, cursor?: string | null, { following }: FeedOptions = {}): Promise<FeedPage> {
      if (!following) return listPage(viewer, undefined, await readHiddenIds(store, viewer), cursor)
      const followed = await store.ties.find({
        where: { user_id: requireViewer(viewer), follows: true },
        orderBy: { field: 'followed_at', direction: 'desc' },
        limit: MAX_FEED_SOURCES,
      })
      return listPage(viewer, followed.map(({ other_id }) => other_id), await readHiddenIds(store, viewer), cursor)
    },

    async listPublic(viewer: Viewer, handle: string, cursor?: string | null): Promise<FeedPage> {
      const found = await findPerson(store, viewer, handle)
      if (!found || found.tie?.is_hidden) return { items: [], nextCursor: null }
      return listPage(viewer, found.user.id, await readHiddenIds(store, viewer), cursor)
    },

    async create(viewer: Viewer, input: DreamInput): Promise<DreamView> {
      const { id: user_id, default_visibility } = await requireUser(store, viewer)
      const startedAt = now()
      const time = startedAt.toISOString()
      const blank: Dream = {
        id: createId(),
        user_id,
        date: requirePastDate(input.date, startedAt),
        kind: 'night',
        title: '',
        title_candidates: [],
        description: requireText(input.description, '夢境內容'),
        tags: [],
        visibility: default_visibility,
        created_at: time,
        updated_at: time,
      }
      const dream = applyPatch(blank, input, validators)
      dream.title ||= dream.title_candidates[0] ?? ''
      await store.commit([save('dreams', dream)])
      if (dream.visibility === 'public') await refreshLater(user_id)
      return toDreamView(dream, viewer)
    },

    async update(viewer: Viewer, id: string, patch: DreamPatch): Promise<DreamView> {
      const current = await requireOwnDream(store, viewer, id)
      const time = now().toISOString()
      const dream = { ...applyPatch(current, patch, validators), updated_at: time }
      const changes = changesBetween(current, dream)
      if (!Object.keys(changes).length) return toDreamView(current, viewer)
      await store.commit([
        save('dreams', dream),
        save('editLogs', { id: createId(), dream_id: id, changes: fitChanges(changes), created_at: time }),
        ...(dream.visibility === 'private' ? [remove('matchTraits', id)] : []),
      ])
      if (dream.visibility === 'public' || current.visibility === 'public') await refreshLater(dream.user_id)
      return toDreamView(dream, viewer)
    },

    async delete(viewer: Viewer, id: string): Promise<void> {
      const { user_id, visibility } = await requireOwnDream(store, viewer, id)
      const where = { dream_id: id }
      const [artworks, comments, editLogs] = await Promise.all([
        store.artworks.keys({ where }),
        store.comments.keys({ where }),
        store.editLogs.keys({ where }),
      ])
      await store.commit([
        ...artworks.map((key) => remove('artworks', key)),
        ...comments.map((key) => remove('comments', key)),
        ...editLogs.map((key) => remove('editLogs', key)),
        remove('matchTraits', id),
        remove('dreams', id),
      ])
      if (visibility === 'public') await refreshLater(user_id)
    },

    async history(viewer: Viewer, id: string): Promise<EditLog[]> {
      const dream = await requireViewableDream(store, viewer, id)
      if (dream.user_id !== viewer) throw notFound('夢境')
      return store.editLogs.find({ where: { dream_id: id }, orderBy: { field: 'created_at', direction: 'asc' } })
    },
  }
}
