import type { EditLog, Message, Tie, User } from '../domain/entities'
import { DomainError } from '../domain/errors'
import { normalizeHandle } from '../domain/handles'
import { deletedSubject } from '../domain/identities'
import { remove, save, type Change, type Store } from '../ports/store'
import { toArtworkView, type ArtworkView } from './artworks'
import { toCategoryView, type CategoryView } from './categories'
import { viewComments, type CommentView } from './comments'
import { requireUser, type Dependencies, type PublicAuthor, type Viewer } from './context'
import { toDreamView, type DreamView } from './dreams'
import { deleteMatching, exportMatching, type SavedMatching } from './matches'
import { readPeople } from './people'
import { deleteSecurity, exportSecurity, type SavedSecurity } from './security'
import { settle, tryWrite } from './settle'
import { canSee, leaveThreads, toMessageView, type MessageView } from './threads'

// The person is null after leaving.
export interface SavedConversation {
  person: PublicAuthor | null
  messages: MessageView[]
}

export interface AccountData {
  user: User
  dreams: DreamView[]
  categories: CategoryView[]
  artworks: ArtworkView[]
  comments: CommentView[]
  editLogs: EditLog[]
  following: PublicAuthor[]
  blocked: PublicAuthor[]
  conversations: SavedConversation[]
  matching: SavedMatching
  security: SavedSecurity
}

// A block stays in place, because signing up again brings back the same user id.
async function leavePeople(store: Store, userId: string): Promise<Change[]> {
  const [own, others, blockedBy, blocking] = await Promise.all([
    store.ties.keys({ where: { user_id: userId } }),
    store.ties.keys({ where: { other_id: userId } }),
    store.ties.find({ where: { user_id: userId, is_hidden: true, blocked_by: true } }),
    store.ties.find({ where: { other_id: userId, is_hidden: true, blocks: true } }),
  ])
  const kept: Tie[] = [
    ...blockedBy.map((tie) => ({ ...tie, blocks: false, hidden_at: '' })),
    ...blocking.map((tie) => ({ ...tie, blocked_by: false })),
  ]
  const keptIds = new Set(kept.map(({ id }) => id))
  return [
    ...kept.map((tie) => save('ties', tie)),
    ...[...own, ...others].filter((id) => !keptIds.has(id)).map((id) => remove('ties', id)),
  ]
}

export const createAccountUsecases = ({ store, now }: Dependencies) => ({
  async exportData(viewer: Viewer): Promise<AccountData> {
    const user = await requireUser(store, viewer)
    const where = { user_id: user.id }
    const [dreams, categories, artworks, comments, ties, sides] = await Promise.all([
      store.dreams.find({ where }),
      store.categories.find({ where }),
      store.artworks.find({ where }),
      store.comments.find({ where }),
      store.ties.find({ where }),
      store.conversations.find({ where }),
    ])
    const [people, messages] = await Promise.all([
      readPeople(store, viewer, [...ties, ...sides].map(({ other_id }) => other_id)),
      store.messages.find({
        where: { thread_id: sides.map(({ thread_id }) => thread_id) },
        orderBy: { field: 'created_at', direction: 'asc' },
      }),
    ])
    const authorOf = (id: string): PublicAuthor | null => {
      const person = people.get(id)?.person
      return person ? { handle: person.handle, name: person.name, avatar_url: person.avatar_url, bio: person.bio } : null
    }
    const threads = new Map(sides.map(({ thread_id }): [string, Message[]] => [thread_id, []]))
    for (const message of messages) threads.get(message.thread_id)?.push(message)
    const time = now()
    return {
      user,
      dreams: dreams.map((dream) => toDreamView(dream, viewer)),
      categories: categories.map(toCategoryView),
      artworks: artworks.filter(({ dream_id }) => dream_id).map((artwork) => toArtworkView(artwork, viewer, time)),
      comments: await viewComments(store, viewer, comments),
      editLogs: await store.editLogs.find({ where: { dream_id: dreams.map(({ id }) => id) } }),
      following: ties.filter(({ follows }) => follows).flatMap(({ other_id }) => authorOf(other_id) ?? []),
      blocked: ties.filter(({ blocks }) => blocks).flatMap(({ other_id }) => authorOf(other_id) ?? []),
      conversations: sides
        .map((side) => ({
          person: authorOf(side.other_id),
          messages: (threads.get(side.thread_id) ?? [])
            .filter((message) => canSee(side, message))
            .map((message) => toMessageView(message, viewer, time)),
        }))
        .filter(({ messages }) => messages.length),
      matching: await exportMatching(store, user.id, time),
      security: await exportSecurity(store, user.id),
    }
  },

  // The server checks the confirmation, which it wants while two steps are on.
  async deleteAccount(viewer: Viewer, handle: string, _confirmation?: string): Promise<void> {
    await settle(async () => {
      const user = await requireUser(store, viewer)
      if (normalizeHandle(handle) !== user.handle) throw new DomainError('invalid', '輸入的 ID 與帳號不符')

      const where = { user_id: user.id }
      const [dreams, artworks, categories, comments, identities] = await Promise.all([
        store.dreams.keys({ where }),
        store.artworks.keys({ where }),
        store.categories.keys({ where }),
        store.comments.find({ where }),
        store.identities.find({ where }),
      ])
      const own = new Set(dreams)
      const elsewhere = comments.filter(({ dream_id }) => !own.has(dream_id))
      const roots = elsewhere.filter(({ parent_id }) => !parent_id)
      const [received, editLogs, people, matches, threads, security, reports, replies] = await Promise.all([
        store.comments.keys({ where: { dream_id: dreams } }),
        store.editLogs.keys({ where: { dream_id: dreams } }),
        leavePeople(store, user.id),
        deleteMatching(store, user.id),
        leaveThreads(store, user.id),
        deleteSecurity(store, user.id),
        store.reports.find({ where }),
        store.comments.find({
          where: { dream_id: [...new Set(roots.map(({ dream_id }) => dream_id))], parent_id: roots.map(({ id }) => id) },
        }),
      ])
      const answered = new Set(replies.filter(({ user_id }) => user_id !== user.id).map(({ parent_id }) => parent_id))
      // A one-way mark leads back to the same user id, so signing up again resets neither quotas nor limits.
      const marks = await Promise.all(
        identities.map(async (identity) =>
          save('identities', { ...identity, subject: await deletedSubject(identity.provider, identity.subject), email: '' }),
        ),
      )
      const changes = [
        ...marks,
        ...people,
        ...matches.changes,
        ...threads.changes,
        ...security.changes,
        ...reports.map((report) => save('reports', { ...report, user_id: '' })),
        ...artworks.map((key) => remove('artworks', key)),
        ...elsewhere
          .filter(({ id }) => answered.has(id))
          .map((comment) => save('comments', { ...comment, user_id: '', content: '', mentions: [] })),
        ...elsewhere.filter(({ id }) => !answered.has(id)).map(({ id }) => remove('comments', id)),
        ...received.map((key) => remove('comments', key)),
        ...editLogs.map((key) => remove('editLogs', key)),
        ...categories.map((key) => remove('categories', key)),
        ...dreams.map((key) => remove('dreams', key)),
        remove('users', user.id),
      ]
      return (await tryWrite(store, changes, [...matches.expected, ...threads.expected, ...security.expected])) || undefined
    })
  },
})
