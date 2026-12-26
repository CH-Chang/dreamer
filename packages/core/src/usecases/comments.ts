import type { Comment, CommentTarget, Dream } from '../domain/entities'
import { DomainError } from '../domain/errors'
import { requireText } from '../domain/validation'
import { remove, save, type Store } from '../ports/store'
import {
  canViewArtwork,
  forbidden,
  notFound,
  readAuthors,
  readHiddenIds,
  readTie,
  requireUser,
  requireViewableDream,
  requireViewer,
  type Dependencies,
  type PublicAuthor,
  type Viewer,
} from './context'

export interface CommentInput {
  target_type: CommentTarget
  target_id: string
  content: string
  parent_id?: string | null
}

export interface CommentView extends Omit<Comment, 'user_id' | 'mentions'> {
  author: PublicAuthor | null
  mentions: PublicAuthor[]
  is_mine: boolean
}

const TYPED_MENTION = /(?<![\w.@])@([a-z][a-z0-9_]{2,19})(?![\w@])/gi
const STORED_MENTION = /@\{(\d+)\}/g

async function storeMentions(store: Store, author: string, text: string): Promise<Pick<Comment, 'content' | 'mentions'>> {
  const handles = new Set(Array.from(text.matchAll(TYPED_MENTION), ([, handle]) => handle.toLowerCase()))
  if (!handles.size) return { content: text, mentions: [] }
  const without = { field: 'id', values: await readHiddenIds(store, author) } as const
  const users = await store.users.find({ where: { handle: [...handles] }, without })
  const positions = new Map(users.map(({ handle }, index) => [handle, index]))
  const content = text.replace(TYPED_MENTION, (typed, handle: string) => {
    const position = positions.get(handle.toLowerCase())
    return position === undefined ? typed : `@{${position}}`
  })
  return { content, mentions: users.map(({ id }) => id) }
}

export async function viewComments(store: Store, viewer: Viewer, comments: Comment[]): Promise<CommentView[]> {
  const authors = await readAuthors(store, comments.flatMap(({ user_id, mentions }) => [user_id, ...mentions]))
  return comments.map(({ user_id, content, mentions, ...rest }) => ({
    ...rest,
    content: content.replace(STORED_MENTION, (stored, position: string) => {
      const id = mentions[Number(position)]
      return id === undefined ? stored : `@${authors.get(id)?.handle ?? '已離開的使用者'}`
    }),
    author: authors.get(user_id) ?? null,
    mentions: mentions.flatMap((id) => authors.get(id) ?? []),
    is_mine: user_id === viewer,
  }))
}

export function createCommentUsecases({ store, createId, now }: Dependencies) {
  const view = async (viewer: Viewer, comment: Comment) => (await viewComments(store, viewer, [comment]))[0]

  const requireTargetDream = async (viewer: Viewer, type: CommentTarget, id: string): Promise<Dream> => {
    if (type === 'dream') return requireViewableDream(store, viewer, id)
    const artwork = await store.artworks.get(id)
    if (artwork?.kind !== type || !canViewArtwork(viewer, artwork)) throw notFound('作品')
    return requireViewableDream(store, viewer, artwork.dream_id, '作品')
  }

  const requireViewable = async (viewer: Viewer, id: string) => {
    const comment = await store.comments.get(id)
    if (!comment) throw notFound('留言')
    return { comment, dream: await requireViewableDream(store, viewer, comment.dream_id, '留言') }
  }

  return {
    async list(viewer: Viewer, dreamId: string): Promise<CommentView[]> {
      await requireViewableDream(store, viewer, dreamId)
      const [found, hiddenIds] = await Promise.all([
        store.comments.find({ where: { dream_id: dreamId }, orderBy: { field: 'created_at', direction: 'asc' } }),
        readHiddenIds(store, viewer),
      ])
      const comments = found.map((comment) =>
        hiddenIds.includes(comment.user_id) ? { ...comment, user_id: '', content: '', mentions: [] } : comment,
      )
      const answered = new Set(comments.filter(({ user_id }) => user_id).map(({ parent_id }) => parent_id))
      return viewComments(store, viewer, comments.filter(({ id, user_id }) => user_id || answered.has(id)))
    },

    async create(viewer: Viewer, input: CommentInput): Promise<CommentView> {
      const { id: user_id } = await requireUser(store, viewer)
      const { target_type, target_id } = input
      const dream = await requireTargetDream(viewer, target_type, target_id)
      const parent = input.parent_id ? await store.comments.get(input.parent_id) : null
      const isHidden = parent !== null && (await readTie(store, user_id, parent.user_id))?.is_hidden
      if (isHidden || (input.parent_id && (parent?.target_type !== target_type || parent.target_id !== target_id))) {
        throw new DomainError('invalid', '找不到要回覆的留言')
      }
      const time = now().toISOString()
      const comment: Comment = {
        id: createId(),
        dream_id: dream.id,
        target_type,
        target_id,
        user_id,
        ...(await storeMentions(store, user_id, requireText(input.content, '留言'))),
        parent_id: parent && (parent.parent_id ?? parent.id),
        created_at: time,
        updated_at: time,
      }
      await store.commit([save('comments', comment)])
      return view(viewer, comment)
    },

    async update(viewer: Viewer, id: string, content: string): Promise<CommentView> {
      const userId = requireViewer(viewer)
      const { comment } = await requireViewable(userId, id)
      if (comment.user_id !== userId) throw forbidden()
      const updated = {
        ...comment,
        ...(await storeMentions(store, userId, requireText(content, '留言'))),
        updated_at: now().toISOString(),
      }
      await store.commit([save('comments', updated)])
      return view(viewer, updated)
    },

    async delete(viewer: Viewer, id: string): Promise<void> {
      const userId = requireViewer(viewer)
      const { comment, dream } = await requireViewable(userId, id)
      if (comment.user_id !== userId && dream.user_id !== userId) throw forbidden()
      const replies = await store.comments.keys({ where: { dream_id: dream.id, parent_id: id } })
      await store.commit([...replies.map((key) => remove('comments', key)), remove('comments', id)])
    },
  }
}
