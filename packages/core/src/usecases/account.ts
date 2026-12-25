import { detachArtworks, quotaWindow } from '../domain/artworks'
import type { EditLog, User } from '../domain/entities'
import { DomainError } from '../domain/errors'
import { normalizeHandle } from '../domain/handles'
import { deletedOwner } from '../domain/identities'
import { remove, save } from '../ports/store'
import { toArtworkView, type ArtworkView } from './artworks'
import { toCategoryView, type CategoryView } from './categories'
import { viewComments, type CommentView } from './comments'
import { requireUser, type Dependencies, type Viewer } from './context'
import { toDreamView, type DreamView } from './dreams'

export interface AccountData {
  user: User
  dreams: DreamView[]
  categories: CategoryView[]
  artworks: ArtworkView[]
  comments: CommentView[]
  editLogs: EditLog[]
}

export const createAccountUsecases = ({ store, now }: Dependencies) => ({
  async exportData(viewer: Viewer): Promise<AccountData> {
    const user = await requireUser(store, viewer)
    const where = { user_id: user.id }
    const [dreams, categories, artworks, comments] = await Promise.all([
      store.dreams.find({ where }),
      store.categories.find({ where }),
      store.artworks.find({ where }),
      store.comments.find({ where }),
    ])
    const time = now()
    return {
      user,
      dreams: dreams.map((dream) => toDreamView(dream, viewer)),
      categories: categories.map(toCategoryView),
      artworks: artworks.filter(({ dream_id }) => dream_id).map((artwork) => toArtworkView(artwork, viewer, time)),
      comments: await viewComments(store, viewer, comments),
      editLogs: await store.editLogs.find({ where: { dream_id: dreams.map(({ id }) => id) } }),
    }
  },

  async deleteAccount(viewer: Viewer, handle: string): Promise<void> {
    const user = await requireUser(store, viewer)
    if (normalizeHandle(handle) !== user.handle) throw new DomainError('invalid', '輸入的 ID 與帳號不符')

    const where = { user_id: user.id }
    const [dreams, artworks, categories, comments, limits, identities] = await Promise.all([
      store.dreams.keys({ where }),
      store.artworks.find({ where }),
      store.categories.keys({ where }),
      store.comments.find({ where }),
      store.rateLimits.keys({ where: { scope: user.id } }),
      store.identities.find({ where, orderBy: { field: 'created_at', direction: 'asc' } }),
    ])
    const own = new Set(dreams)
    const elsewhere = comments.filter(({ dream_id }) => !own.has(dream_id))
    const roots = elsewhere.filter(({ parent_id }) => !parent_id)
    const [received, editLogs, replies] = await Promise.all([
      store.comments.keys({ where: { dream_id: dreams } }),
      store.editLogs.keys({ where: { dream_id: dreams } }),
      store.comments.find({
        where: { dream_id: [...new Set(roots.map(({ dream_id }) => dream_id))], parent_id: roots.map(({ id }) => id) },
      }),
    ])
    const answered = new Set(replies.filter(({ user_id }) => user_id !== user.id).map(({ parent_id }) => parent_id))
    const { month } = quotaWindow(now())
    // Charged artworks keep a one-way mark, so signing up again does not reset the quota.
    const [first] = identities
    const mark = first ? await deletedOwner(first.provider, first.subject) : user.id
    await store.commit([
      ...detachArtworks(artworks, month, mark),
      ...elsewhere
        .filter(({ id }) => answered.has(id))
        .map((comment) => save('comments', { ...comment, user_id: '', content: '', mentions: [] })),
      ...elsewhere.filter(({ id }) => !answered.has(id)).map(({ id }) => remove('comments', id)),
      ...received.map((key) => remove('comments', key)),
      ...editLogs.map((key) => remove('editLogs', key)),
      ...categories.map((key) => remove('categories', key)),
      ...limits.map((key) => remove('rateLimits', key)),
      ...dreams.map((key) => remove('dreams', key)),
      ...identities.map(({ id }) => remove('identities', id)),
      remove('users', user.id),
    ])
  },
})
