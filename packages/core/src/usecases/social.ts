import type { Attachment, Match, ReportReason, ReportType, Tie, User } from '../domain/entities'
import { DomainError } from '../domain/errors'
import { aliasOf } from '../domain/matching'
import {
  isReportReason,
  isReportType,
  MAX_REPORT_NOTE_LENGTH,
  requireString,
  requireValid,
} from '../domain/validation'
import { remove, save, swap } from '../ports/store'
import { viewComments } from './comments'
import {
  findByHandle,
  notFound,
  readAuthors,
  readTie,
  requireAdmin,
  requireUser,
  requireViewableDream,
  requireViewer,
  type Dependencies,
  type PublicAuthor,
  type Viewer,
} from './context'
import { readBlockedMatches } from './matches'
import { findPage, type Page } from './paging'
import { readPeople, readSides, requirePerson, toRelation, type PersonView, type Relation } from './people'
import { put, settle, tryWrite } from './settle'
import { attachmentOf, canSee, createSides, isPending, sideId, toDeclined, toOpen } from './threads'

export interface ReportInput {
  type: Exclude<ReportType, 'match'>
  target: string
  reason: ReportReason
  note: string
}

export interface ReportView {
  id: string
  type: ReportType
  reason: ReportReason
  note: string
  reporter: PublicAuthor | null
  reported: PublicAuthor | null
  message: { text: string; attachment: Attachment | null } | null
  comment: { text: string; dreamId: string } | null
  created_at: string
}

const PAGE_SIZE = 30
// Stands in for the ID of someone blocked in an anonymous chat, and no handle can look like this.
const STRANGER_HANDLE = '~'

const toBlockedStranger = ({ code, seed }: Match): PersonView => ({
  handle: `${STRANGER_HANDLE}${code}`,
  name: aliasOf(seed),
  avatar_url: '',
  bio: '',
  ...toRelation(),
  blocked: true,
})

export function createSocialUsecases({ store, createId, now, notify }: Dependencies) {
  const createTie = (user_id: string, other_id: string): Tie => ({
    id: createId(),
    user_id,
    other_id,
    follows: false,
    followed_by: false,
    blocks: false,
    blocked_by: false,
    is_hidden: false,
    followed_at: '',
    hidden_at: '',
  })

  const requirePair = async (viewer: Viewer, handle: string): Promise<{ me: User; other: User }> => {
    const me = await requireUser(store, viewer)
    const other = await findByHandle(store, handle)
    if (!other) throw notFound('使用者')
    if (other.id === me.id) throw new DomainError('invalid', '不能對自己這樣做')
    return { me, other }
  }

  const readTies = async (userId: string, otherId: string) => {
    const { mine, theirs } = await readSides(store.ties, userId, otherId)
    return {
      mine: mine ?? createTie(userId, otherId),
      theirs: theirs ?? createTie(otherId, userId),
      change: (after: Tie, theirsAfter: Tie) => [put('ties', mine, after), put('ties', theirs, theirsAfter)],
    }
  }

  const openPending = async (userId: string, otherId: string) => {
    const sides = Object.values(await readSides(store.conversations, userId, otherId))
    return sides.filter((side) => side && isPending(side)).map((side) => put('conversations', side, toOpen(side)))
  }

  const setBlocked = async (userId: string, otherId: string, isBlocked: boolean) => {
    const { mine, theirs } = await readSides(store.conversations, userId, otherId)
    const [blankMine, blankTheirs] = createSides(createId(), userId, otherId)
    const own = isBlocked && mine?.state === 'request' ? toDeclined(mine) : (mine ?? blankMine)
    return [
      put('conversations', mine, { ...own, is_blocked: isBlocked }),
      put('conversations', theirs, { ...(theirs ?? blankTheirs), is_blocked: isBlocked }),
    ]
  }

  const listPeople = async (
    viewer: Viewer,
    where: Partial<Tie>,
    idOf: (tie: Tie) => string,
    cursor?: string | null,
    withHidden = false,
  ): Promise<Page<PersonView>> => {
    const field = withHidden ? 'hidden_at' : 'followed_at'
    const { items, nextCursor } = await findPage(store.ties, { where }, field, PAGE_SIZE, cursor)
    const people = await readPeople(store, viewer, items.map(idOf))
    return {
      items: items.flatMap((tie) => {
        const found = people.get(idOf(tie))
        return found && (withHidden || !found.isHidden) ? [found.person] : []
      }),
      nextCursor,
    }
  }

  const unblockStranger = (user_id: string, code: string): Promise<Relation> =>
    settle(async () => {
      const [match] = await store.matches.find({ where: { code, user_id }, limit: 1 })
      if (!match) throw notFound('使用者')
      return (await store.replace([swap('matches', match, { ...match, blocks: false })])) ? toRelation() : undefined
    })

  const describeReported = async (viewer: string, type: ReportType, target: string) => {
    if (type === 'user') {
      const user = await findByHandle(store, target)
      if (!user) throw notFound('使用者')
      if (user.id === viewer) throw new DomainError('invalid', '不能檢舉自己')
      return { reported_id: user.id, message: null, comment: null }
    }
    if (type === 'comment') {
      const comment = await store.comments.get(target)
      if (!comment?.user_id || comment.user_id === viewer) throw notFound('留言')
      await requireViewableDream(store, viewer, comment.dream_id, '留言')
      if ((await readTie(store, viewer, comment.user_id))?.is_hidden) throw notFound('留言')
      const [{ content }] = await viewComments(store, viewer, [comment])
      return { reported_id: comment.user_id, message: null, comment: { text: content, dreamId: comment.dream_id } }
    }
    const message = await store.messages.get(target)
    const side = message && (await store.conversations.get(sideId(message.thread_id, viewer)))
    if (!side || message.user_id === viewer || !canSee(side, message)) throw notFound('訊息')
    return {
      reported_id: message.user_id,
      message: { text: message.text, attachment: attachmentOf(message) },
      comment: null,
    }
  }

  return {
    async follow(viewer: Viewer, handle: string): Promise<Relation> {
      const { me, other } = await requirePair(viewer, handle)
      const { relation, isNew } = await settle(async () => {
        const { mine, theirs, change } = await readTies(me.id, other.id)
        if (mine.blocked_by) throw notFound('使用者')
        if (mine.blocks) throw new DomainError('conflict', '請先解除封鎖')
        if (mine.follows) return { relation: toRelation(mine), isNew: false }
        const after = { ...mine, follows: true, followed_at: now().toISOString() }
        const isWritten = await tryWrite(store, [
          ...change(after, { ...theirs, followed_by: true }),
          ...(after.followed_by ? await openPending(me.id, other.id) : []),
        ])
        return isWritten ? { relation: toRelation(after), isNew: true } : undefined
      })
      if (isNew) notify?.(other.id, { type: 'follow', handle: me.handle })
      return relation
    },

    async unfollow(viewer: Viewer, handle: string): Promise<Relation> {
      const { me, other } = await requirePair(viewer, handle)
      return settle(async () => {
        const { mine, theirs, change } = await readTies(me.id, other.id)
        if (!mine.follows) return toRelation(mine)
        const after = { ...mine, follows: false, followed_at: '' }
        return (await tryWrite(store, change(after, { ...theirs, followed_by: false }))) ? toRelation(after) : undefined
      })
    },

    async block(viewer: Viewer, handle: string): Promise<Relation> {
      const { me, other } = await requirePair(viewer, handle)
      return settle(async () => {
        const { mine, theirs, change } = await readTies(me.id, other.id)
        if (mine.blocks) return toRelation(mine)
        const cut = { follows: false, followed_by: false, followed_at: '', is_hidden: true }
        const after = { ...mine, ...cut, blocks: true, hidden_at: now().toISOString() }
        const isWritten = await tryWrite(store, [
          ...change(after, { ...theirs, ...cut, blocked_by: true }),
          ...(await setBlocked(me.id, other.id, true)),
        ])
        return isWritten ? toRelation(after) : undefined
      })
    },

    async unblock(viewer: Viewer, handle: string): Promise<Relation> {
      if (handle.startsWith(STRANGER_HANDLE)) return unblockStranger(requireViewer(viewer), handle.slice(1))
      const { me, other } = await requirePair(viewer, handle)
      return settle(async () => {
        const { mine, theirs, change } = await readTies(me.id, other.id)
        if (!mine.blocks) return toRelation(mine)
        const is_hidden = mine.blocked_by
        const after = { ...mine, blocks: false, is_hidden, hidden_at: '' }
        const isWritten = await tryWrite(store, [
          ...change(after, { ...theirs, blocked_by: false, is_hidden }),
          ...(await setBlocked(me.id, other.id, is_hidden)),
        ])
        return isWritten ? toRelation(after) : undefined
      })
    },

    async followers(viewer: Viewer, handle: string, cursor?: string | null): Promise<Page<PersonView>> {
      const { user } = await requirePerson(store, viewer, handle)
      return listPeople(viewer, { other_id: user.id, follows: true }, (tie) => tie.user_id, cursor)
    },

    async following(viewer: Viewer, handle: string, cursor?: string | null): Promise<Page<PersonView>> {
      const { user } = await requirePerson(store, viewer, handle)
      return listPeople(viewer, { user_id: user.id, follows: true }, (tie) => tie.other_id, cursor)
    },

    friends: async (viewer: Viewer, cursor?: string | null): Promise<Page<PersonView>> =>
      listPeople(
        viewer,
        { user_id: requireViewer(viewer), follows: true, followed_by: true },
        (tie) => tie.other_id,
        cursor,
      ),

    async blocked(viewer: Viewer, cursor?: string | null): Promise<Page<PersonView>> {
      const user_id = requireViewer(viewer)
      const where = { user_id, is_hidden: true, blocks: true }
      const [page, strangers] = await Promise.all([
        listPeople(viewer, where, (tie) => tie.other_id, cursor, true),
        cursor ? [] : readBlockedMatches(store, user_id),
      ])
      return { ...page, items: [...strangers.map(toBlockedStranger), ...page.items] }
    },

    async report(viewer: Viewer, input: ReportInput): Promise<void> {
      const { id: user_id } = await requireUser(store, viewer)
      const type = requireValid(input.type, isReportType, '檢舉對象')
      const report = {
        id: createId(),
        user_id,
        type,
        reason: requireValid(input.reason, isReportReason, '檢舉原因'),
        note: requireString(input.note, '說明', MAX_REPORT_NOTE_LENGTH).trim(),
        ...(await describeReported(user_id, type, input.target)),
        created_at: now().toISOString(),
      }
      await store.commit([save('reports', report)])
    },

    async reports(viewer: Viewer, cursor?: string | null): Promise<Page<ReportView>> {
      await requireAdmin(store, viewer)
      const { items, nextCursor } = await findPage(store.reports, {}, 'created_at', PAGE_SIZE, cursor)
      const authors = await readAuthors(store, items.flatMap(({ user_id, reported_id }) => [user_id, reported_id]))
      return {
        items: items.map(({ user_id, reported_id, ...report }) => ({
          ...report,
          reporter: authors.get(user_id) ?? null,
          reported: authors.get(reported_id) ?? null,
        })),
        nextCursor,
      }
    },

    async resolveReport(viewer: Viewer, id: string): Promise<void> {
      await requireAdmin(store, viewer)
      if (!(await store.reports.get(id))) throw notFound('檢舉')
      await store.commit([remove('reports', id)])
    },
  }
}
