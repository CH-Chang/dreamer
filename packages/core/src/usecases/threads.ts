import type { Attachment, Conversation, Message, OnceState } from '../domain/entities'
import { remove, save, stored, type Change, type Store, type Stored } from '../ports/store'
import type { Viewer } from './context'

export type AttachmentView = Omit<Attachment, 'once'> & { once?: OnceState }

export interface MessageView {
  id: string
  clientId: string
  text: string
  attachment: AttachmentView | null
  is_mine: boolean
  created_at: string
}

// The changes hold only while everything they were made from stays as it was.
export interface Leaving {
  changes: Change[]
  expected: Stored[]
}

const GONE = 'gone:'
const OPEN_MS = 60_000
const WAIT_MS = 14 * 86_400_000

export const sideId = (threadId: string, userId: string) => `${threadId}:${userId}`

export const isGone = ({ other_id }: Conversation) => other_id.startsWith(GONE)

export const justAfter = (time: string) => (time ? new Date(Date.parse(time) + 1).toISOString() : '')

export const canSee = (side: Conversation, message: Message) =>
  message.thread_id === side.thread_id && message.created_at >= side.visible_from

export function onceStateOf({ user_id, opened_at, created_at }: Message, now: Date): OnceState {
  if (opened_at) return 'opened'
  return !user_id || now.getTime() >= Date.parse(created_at) + WAIT_MS ? 'expired' : 'waiting'
}

export const canOpen = (side: Conversation, message: Message) =>
  message.once &&
  message.user_id !== '' &&
  message.user_id !== side.user_id &&
  side.state === 'open' &&
  !side.is_blocked &&
  canSee(side, message)

export const isBeingOpened = ({ opened_at }: Message, now: Date) =>
  opened_at !== '' && now.getTime() < Date.parse(opened_at) + OPEN_MS

export const isSpent = (message: Message, now: Date) =>
  !message.thread_id || (onceStateOf(message, now) !== 'waiting' && !isBeingOpened(message, now))

const attachmentAs = <T>({ attachment, url, once }: Message, mark: T) =>
  attachment && (once ? { ...attachment, url: '', once: mark } : { ...attachment, url })

export const attachmentOf = (message: Message): Attachment | null => attachmentAs(message, true as const)

export const toMessageView = (message: Message, viewer: Viewer, now: Date): MessageView => ({
  id: message.id,
  clientId: message.client_id,
  text: message.text,
  attachment: attachmentAs(message, onceStateOf(message, now)),
  is_mine: message.user_id === viewer,
  created_at: message.created_at,
})

export function createSides(threadId: string, userId: string, otherId: string): [Conversation, Conversation] {
  const side = (user_id: string, other_id: string): Conversation => ({
    id: sideId(threadId, user_id),
    thread_id: threadId,
    user_id,
    other_id,
    state: 'new',
    box: 'hidden',
    is_blocked: false,
    unread: 0,
    last_message_id: '',
    last_at: '',
    read_at: '',
    read_up_to: '',
    visible_from: '',
  })
  return [side(userId, otherId), side(otherId, userId)]
}

export const isPending = ({ state }: Conversation) => state === 'request' || state === 'requested' || state === 'declined'

export const toOpen = (side: Conversation): Conversation => ({
  ...side,
  state: 'open',
  box: side.box === 'hidden' ? 'hidden' : 'open',
})

// Hides what was written so far from this side alone.
export const toEmpty = (side: Conversation): Conversation => ({
  ...side,
  box: 'hidden',
  unread: 0,
  last_message_id: '',
  read_at: side.last_at,
  visible_from: justAfter(side.last_at),
})

export const toDeclined = (side: Conversation): Conversation => ({ ...toEmpty(side), state: 'declined' })

// Out of every conversation, a photo seen once stays until its sender deleted the file.
export const removeMessage = (message: Message): Change =>
  message.once && message.url && message.user_id
    ? save('messages', { ...message, thread_id: '', client_id: '', text: '' })
    : remove('messages', message.id)

export async function removeThreads(store: Store, thread_id: string[], leaver = ''): Promise<Change[]> {
  const [keys, photos] = await Promise.all([
    store.messages.keys({ where: { thread_id } }),
    store.messages.find({ where: { thread_id, once: true } }),
  ])
  return [
    ...keys.map((key) => remove('messages', key)),
    ...photos.filter(({ user_id }) => user_id !== leaver).map(removeMessage),
  ]
}

// The other person keeps the conversation, and it goes away when nobody has it any more.
export async function leaveThreads(store: Store, userId: string): Promise<Leaving> {
  const own = await store.conversations.find({ where: { user_id: userId } })
  const others = await store.conversations.find({
    where: { id: own.map(({ thread_id, other_id }) => sideId(thread_id, other_id)) },
  })
  const kept = others.filter(({ box }) => box !== 'hidden')
  const keptIds = new Set(kept.map(({ thread_id }) => thread_id))
  const [abandoned, unsent, sent] = await Promise.all([
    removeThreads(store, own.map(({ thread_id }) => thread_id).filter((id) => !keptIds.has(id)), userId),
    store.messages.keys({ where: { user_id: userId, thread_id: '' } }),
    store.messages.find({ where: { user_id: userId, thread_id: [...keptIds] } }),
  ])
  return {
    changes: [
      ...abandoned,
      ...unsent.map((key) => remove('messages', key)),
      ...sent.map((message) => save('messages', { ...message, user_id: '', client_id: '' })),
      ...kept.map((side) => save('conversations', { ...side, other_id: `${GONE}${side.thread_id}` })),
      ...own.map(({ id }) => remove('conversations', id)),
      ...others.filter(({ box }) => box === 'hidden').map(({ id }) => remove('conversations', id)),
    ],
    expected: [...stored('conversations', [...own, ...others]), ...stored('messages', sent)],
  }
}
