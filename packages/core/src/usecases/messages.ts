import type { Attachment, Conversation, Message, User } from '../domain/entities'
import { DomainError } from '../domain/errors'
import { quotaPeriods, STRANGER_DAILY_LIMIT } from '../domain/quotas'
import {
  isAttachmentKind,
  isDriveUrl,
  MAX_ATTACHMENT_SIZE,
  MAX_MESSAGE_LENGTH,
  requireString,
  requireText,
  requireValid,
} from '../domain/validation'
import { remove, save, swap } from '../ports/store'
import { findByHandle, notFound, readTie, requireUser, requireViewer, type Dependencies, type Viewer } from './context'
import { countNews, seeToday } from './matches'
import { findPage, type Page } from './paging'
import { readPeople, readSides, toRelation, type PersonView } from './people'
import { put, settle, tryWrite } from './settle'
import {
  canSee,
  createSides,
  isGone,
  justAfter,
  sideId,
  toDeclined,
  toEmpty,
  toMessageView,
  toOpen,
  type MessageView,
} from './threads'

export type MessageBox = 'open' | 'requests'

export interface MessageInput {
  handle: string
  clientId: string
  text: string
  attachment?: Attachment | null
}

export interface ConversationView {
  person: PersonView
  state: 'new' | 'requested' | 'request' | 'open' | 'closed'
  last: MessageView | null
  unread: number
  // The last of the messages of the viewer that the other has read.
  readUpTo: string | null
  updated_at: string
}

export interface UnreadCounts {
  open: number
  requests: number
  matches: number
}

const CONVERSATION_PAGE_SIZE = 20
const MESSAGE_PAGE_SIZE = 30
const MAX_NAME_LENGTH = 200
// Stands in for the ID of a person who left, and no handle can look like this.
const GONE_HANDLE = '~'

const closed = () => new DomainError('conflict', '目前無法傳送訊息給對方', 'closed')

const isMessageBox = (value: unknown): value is MessageBox => value === 'open' || value === 'requests'

const goneAs = ({ thread_id }: Conversation): PersonView => ({
  handle: `${GONE_HANDLE}${thread_id}`,
  name: '已離開的使用者',
  avatar_url: '',
  bio: '',
  ...toRelation(),
})

function stateOf(side: Conversation, isClosed: boolean): ConversationView['state'] {
  if (isClosed || side.is_blocked) return 'closed'
  return side.state === 'declined' ? 'new' : side.state
}

// Answering a request opens the conversation and shows that it was read.
const answered = (mine: Conversation, theirs: Conversation): [Conversation, Conversation] => [
  { ...toOpen(mine), box: 'open', unread: 0, read_at: mine.last_at },
  { ...toOpen(theirs), read_up_to: mine.last_message_id || theirs.read_up_to },
]

export function createMessageUsecases({ store, counters, createId, now, notify, findAttachment }: Dependencies) {
  const viewAll = async (userId: string, sides: Conversation[]): Promise<ConversationView[]> => {
    const [people, messages] = await Promise.all([
      readPeople(store, userId, sides.map(({ other_id }) => other_id)),
      store.messages.find({ where: { id: sides.map(({ last_message_id }) => last_message_id).filter(Boolean) } }),
    ])
    const lastOf = new Map(messages.map((message) => [message.id, toMessageView(message, userId)]))
    return sides.map((side) => {
      const found = people.get(side.other_id)
      return {
        person: found?.person ?? goneAs(side),
        state: stateOf(side, !found || found.isHidden),
        last: lastOf.get(side.last_message_id) ?? null,
        unread: side.unread,
        readUpTo: side.read_up_to || null,
        updated_at: side.last_at,
      }
    })
  }

  const view = async (userId: string, side: Conversation) => (await viewAll(userId, [side]))[0]

  const findOther = async (userId: string, handle: string): Promise<User> => {
    const other = await findByHandle(store, handle)
    if (!other) throw notFound('使用者')
    if (other.id === userId) throw new DomainError('invalid', '不能傳訊息給自己')
    return other
  }

  const findSide = async (userId: string, handle: string): Promise<{ side?: Conversation; otherId: string }> => {
    if (handle.startsWith(GONE_HANDLE)) {
      const side = await store.conversations.get(sideId(handle.slice(GONE_HANDLE.length), userId))
      if (!side || !isGone(side)) throw notFound('對話')
      return { side, otherId: side.other_id }
    }
    const { id: otherId } = await findOther(userId, handle)
    const [side] = await store.conversations.find({ where: { user_id: userId, other_id: otherId }, limit: 1 })
    return { side, otherId }
  }

  const readAttachment = async (
    userId: string,
    input?: Attachment | null,
  ): Promise<Pick<Message, 'url' | 'attachment'>> => {
    if (!input) return { url: '', attachment: null }
    const url = requireValid(input.url, isDriveUrl, '檔案位置')
    const found = await findAttachment?.(userId, url)
    if (!found) throw new DomainError('invalid', '這個檔案不是為你的訊息上傳的')
    const { kind, size } = found
    if (kind !== requireValid(input.kind, isAttachmentKind, '檔案類型')) throw new DomainError('invalid', '檔案類型不正確')
    if (size > MAX_ATTACHMENT_SIZE[kind]) throw new DomainError('invalid', '檔案太大')
    const { width, height, seconds } = input
    const name = requireString(input.name, '檔案名稱', MAX_NAME_LENGTH)
    return { url, attachment: { kind, name, size, width, height, seconds } }
  }

  const takeStranger = async (userId: string) => {
    const { day } = quotaPeriods(now())
    const id = `strangers:${userId}:${day.name}`
    if (!(await counters.take({ id, limit: STRANGER_DAILY_LIMIT, expiresAt: day.endsAt }))) {
      throw new DomainError('quota', '今天傳給新對象的訊息太多了，明天再來')
    }
    return () => counters.giveBack(id)
  }

  const hide = async (viewer: Viewer, handle: string, onlyRequests: boolean): Promise<void> => {
    const userId = requireViewer(viewer)
    await settle(async () => {
      const { side } = await findSide(userId, handle)
      if (!side || (onlyRequests && side.state !== 'request')) return true
      if (isGone(side)) {
        const messages = await store.messages.keys({ where: { thread_id: side.thread_id } })
        await store.commit([...messages.map((key) => remove('messages', key)), remove('conversations', side.id)])
        return true
      }
      const after = side.state === 'request' ? toDeclined(side) : toEmpty(side)
      return (await store.replace([swap('conversations', side, after)])) || undefined
    })
  }

  return {
    async conversations(viewer: Viewer, box: MessageBox, cursor?: string | null): Promise<Page<ConversationView>> {
      const user_id = requireViewer(viewer)
      const where = { user_id, box: requireValid(box, isMessageBox, '訊息匣') }
      const page = await findPage(store.conversations, { where }, 'last_at', CONVERSATION_PAGE_SIZE, cursor)
      return { ...page, items: await viewAll(user_id, page.items) }
    },

    async open(viewer: Viewer, handle: string): Promise<ConversationView> {
      const userId = requireViewer(viewer)
      const { side, otherId } = await findSide(userId, handle)
      if (!side?.last_message_id && (await readTie(store, userId, otherId))?.blocked_by) throw notFound('使用者')
      return view(userId, side ?? createSides('', userId, otherId)[0])
    },

    async list(viewer: Viewer, handle: string, cursor?: string | null): Promise<Page<MessageView>> {
      const userId = requireViewer(viewer)
      const { side } = await findSide(userId, handle)
      if (!side) return { items: [], nextCursor: null }
      const filter = {
        where: { thread_id: side.thread_id },
        range: { field: 'created_at', from: side.visible_from },
      } as const
      const page = await findPage(store.messages, filter, 'created_at', MESSAGE_PAGE_SIZE, cursor)
      return { ...page, items: page.items.map((message) => toMessageView(message, userId)) }
    },

    async send(viewer: Viewer, input: MessageInput): Promise<MessageView> {
      const userId = requireViewer(viewer)
      const client_id = requireText(input.clientId, '訊息代碼')
      const text = requireString(input.text, '訊息', MAX_MESSAGE_LENGTH).trim()
      if (!text && !input.attachment) throw new DomainError('invalid', '訊息不可為空')

      const { url, attachment } = await readAttachment(userId, input.attachment)

      const { message, signal, me, other } = await settle(async () => {
        const me = await requireUser(store, viewer)
        const other = await findOther(me.id, input.handle)
        const [repeated] = await store.messages.find({ where: { user_id: me.id, client_id }, limit: 1 })
        if (repeated) return { message: repeated, signal: null, me, other }
        const { mine, theirs } = await readSides(store.conversations, me.id, other.id)
        const [blankMine, blankTheirs] = createSides(createId(), me.id, other.id)
        const own = mine ?? blankMine
        const their = theirs ?? blankTheirs
        if (own.is_blocked) throw closed()

        const isAnswer = own.state === 'request' || own.state === 'declined'
        let isOpen = own.state === 'open' || isAnswer
        if (!isOpen) {
          const tie = await readTie(store, me.id, other.id)
          if (tie?.is_hidden) throw closed()
          isOpen = Boolean(tie?.follows && tie.followed_by)
        }
        if (!isOpen && own.state === 'requested') {
          throw new DomainError('conflict', '對方接受後才能繼續傳訊息', 'waiting')
        }
        if (!isOpen && url) throw new DomainError('invalid', '對方接受前只能傳文字', 'text_only')

        const time = now().toISOString()
        const created_at = time > own.last_at ? time : justAfter(own.last_at)
        const message: Message = {
          id: createId(),
          thread_id: own.thread_id,
          user_id: me.id,
          client_id,
          text,
          url,
          attachment,
          created_at,
        }
        const news = { last_message_id: message.id, last_at: created_at }
        const isDeclined = !isOpen && their.state === 'declined'
        const [ownBefore, theirBefore] = isAnswer ? answered(own, their) : [own, their]
        const ownAfter: Conversation = { ...ownBefore, ...news, state: isOpen ? 'open' : 'requested', box: 'open' }
        const theirAfter: Conversation = isDeclined
          ? { ...their, last_at: created_at, visible_from: justAfter(created_at) }
          : {
              ...theirBefore,
              ...news,
              state: isOpen ? 'open' : 'request',
              box: isOpen ? 'open' : 'requests',
              unread: their.unread + 1,
            }

        const giveBack = isOpen ? undefined : await takeStranger(me.id)
        const isWritten = await tryWrite(store, [
          put('conversations', mine, ownAfter),
          put('conversations', theirs, theirAfter),
          save('messages', message),
        ])
        if (!isWritten) return void (await giveBack?.())
        return { message, signal: isDeclined ? null : isOpen ? ('message' as const) : ('request' as const), me, other }
      })
      if (signal) notify?.(other.id, { type: signal, handle: me.handle })
      return toMessageView(message, viewer)
    },

    async accept(viewer: Viewer, handle: string): Promise<ConversationView> {
      const me = await requireUser(store, viewer)
      const other = await findOther(me.id, handle)
      const { side, isNew } = await settle(async () => {
        const { mine, theirs } = await readSides(store.conversations, me.id, other.id)
        if (mine?.is_blocked) throw closed()
        if (mine?.state === 'open') return { side: mine, isNew: false }
        if (!mine || !theirs || mine.state !== 'request') throw new DomainError('conflict', '這則訊息請求已經不在了')
        const [after, theirsAfter] = answered(mine, theirs)
        const isWritten = await store.replace([
          swap('conversations', mine, after),
          swap('conversations', theirs, theirsAfter),
        ])
        return isWritten ? { side: after, isNew: true } : undefined
      })
      if (isNew) notify?.(other.id, { type: 'request', handle: me.handle })
      return view(me.id, side)
    },

    decline: (viewer: Viewer, handle: string): Promise<void> => hide(viewer, handle, true),

    clear: (viewer: Viewer, handle: string): Promise<void> => hide(viewer, handle, false),

    async read(viewer: Viewer, handle: string, messageId: string): Promise<void> {
      const me = await requireUser(store, viewer)
      const message = await store.messages.get(messageId)
      const receiver = await settle(async () => {
        const { side: mine, otherId } = await findSide(me.id, handle)
        if (!mine || !message || !canSee(mine, message)) throw notFound('訊息')
        if (message.created_at <= mine.read_at) return ''
        const fromOther = { thread_id: mine.thread_id, user_id: otherId }
        const isLast = message.created_at >= mine.last_at || isGone(mine)
        const unread = isLast
          ? 0
          : await store.messages.count({
              where: fromOther,
              range: { field: 'created_at', from: justAfter(message.created_at) },
            })
        const writes = [put('conversations', mine, { ...mine, unread, read_at: message.created_at })]
        let isReceipt = false
        if (mine.state === 'open' && !mine.is_blocked && !isGone(mine)) {
          const [theirs, [seen]] = await Promise.all([
            store.conversations.get(sideId(mine.thread_id, otherId)),
            store.messages.find({
              where: fromOther,
              range: { field: 'created_at', to: message.created_at },
              orderBy: { field: 'created_at', direction: 'desc' },
              limit: 1,
            }),
          ])
          if (theirs && seen && theirs.read_up_to !== seen.id) {
            writes.push(put('conversations', theirs, { ...theirs, read_up_to: seen.id }))
            isReceipt = true
          }
        }
        return (await tryWrite(store, writes)) ? (isReceipt ? otherId : '') : undefined
      })
      if (receiver) notify?.(receiver, { type: 'read', handle: me.handle })
    },

    async unread(viewer: Viewer): Promise<UnreadCounts> {
      const user_id = requireViewer(viewer)
      const [counts, matches] = await Promise.all([
        store.conversations.countBy('box', {
          where: { user_id, box: ['open', 'requests'] },
          range: { field: 'unread', from: 1 },
        }),
        countNews(store, user_id, now()),
        seeToday(store, user_id, now()),
      ])
      return { open: counts.get('open') ?? 0, requests: counts.get('requests') ?? 0, matches }
    },

    async unsend(viewer: Viewer, messageId: string): Promise<void> {
      const me = await requireUser(store, viewer)
      const receiver = await settle(async () => {
        const message = await store.messages.get(messageId)
        const mine = message && (await store.conversations.get(sideId(message.thread_id, me.id)))
        if (!mine || message.user_id !== me.id || !canSee(mine, message)) throw notFound('訊息')
        const { thread_id, created_at } = message
        const newest = { orderBy: { field: 'created_at', direction: 'desc' }, limit: 2 } as const
        const [theirs, latest, own] = await Promise.all([
          store.conversations.get(sideId(thread_id, mine.other_id)),
          store.messages.find({ where: { thread_id }, ...newest }),
          mine.read_up_to === messageId
            ? store.messages.find({
                where: { thread_id, user_id: me.id },
                range: { field: 'created_at', to: created_at },
                ...newest,
              })
            : [],
        ])
        const previous = latest.find(({ id }) => id !== messageId)

        const without = (side: Conversation): Conversation => {
          if (side.last_message_id !== messageId) return side
          const last_message_id = previous && canSee(side, previous) ? previous.id : ''
          const isWithdrawn = side.state === 'requested' || side.state === 'request'
          return {
            ...side,
            last_message_id,
            box: last_message_id ? side.box : 'hidden',
            state: isWithdrawn ? 'new' : side.state,
          }
        }
        const ownRead = mine.read_up_to === messageId ? (own.find(({ id }) => id !== messageId)?.id ?? '') : mine.read_up_to
        const writes = [put('conversations', mine, { ...without(mine), read_up_to: ownRead })]
        const isUnread = theirs && theirs.unread > 0 && created_at > theirs.read_at
        if (theirs) {
          writes.push(put('conversations', theirs, { ...without(theirs), unread: theirs.unread - (isUnread ? 1 : 0) }))
        }
        if (!(await tryWrite(store, [...writes, remove('messages', messageId)]))) return undefined
        return theirs && !theirs.is_blocked && canSee(theirs, message) ? theirs.user_id : ''
      })
      if (receiver) notify?.(receiver, { type: 'unsend', handle: me.handle })
    },

    // Only the two people of a conversation, and nobody after the sender left.
    async canView(viewer: Viewer, driveUrl: string): Promise<boolean> {
      if (!viewer || !isDriveUrl(driveUrl)) return false
      const messages = await store.messages.find({ where: { url: driveUrl } })
      const sides = await store.conversations.find({
        where: { id: messages.map(({ thread_id }) => sideId(thread_id, viewer)) },
      })
      return messages.some(
        (message) =>
          message.user_id !== '' &&
          sides.some((side) => canSee(side, message) && (side.state === 'open' || !side.is_blocked)),
      )
    },
  }
}
