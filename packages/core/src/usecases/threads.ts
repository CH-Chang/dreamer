import type { Attachment, Conversation, Message } from '../domain/entities'
import { remove, save, stored, type Change, type Store, type Stored } from '../ports/store'
import type { Viewer } from './context'

export interface MessageView {
  id: string
  clientId: string
  text: string
  attachment: Attachment | null
  is_mine: boolean
  created_at: string
}

// The changes hold only while everything they were made from stays as it was.
export interface Leaving {
  changes: Change[]
  expected: Stored[]
}

const GONE = 'gone:'

export const sideId = (threadId: string, userId: string) => `${threadId}:${userId}`

export const isGone = ({ other_id }: Conversation) => other_id.startsWith(GONE)

export const justAfter = (time: string) => (time ? new Date(Date.parse(time) + 1).toISOString() : '')

export const canSee = (side: Conversation, message: Message) =>
  message.thread_id === side.thread_id && message.created_at >= side.visible_from

export const attachmentOf = ({ attachment, url }: Message): Attachment | null => attachment && { ...attachment, url }

export const toMessageView = (message: Message, viewer: Viewer): MessageView => ({
  id: message.id,
  clientId: message.client_id,
  text: message.text,
  attachment: attachmentOf(message),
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

// The other person keeps the conversation, and it goes away when nobody has it any more.
export async function leaveThreads(store: Store, userId: string): Promise<Leaving> {
  const own = await store.conversations.find({ where: { user_id: userId } })
  const others = await store.conversations.find({
    where: { id: own.map(({ thread_id, other_id }) => sideId(thread_id, other_id)) },
  })
  const kept = others.filter(({ box }) => box !== 'hidden')
  const keptIds = new Set(kept.map(({ thread_id }) => thread_id))
  const [abandoned, sent] = await Promise.all([
    store.messages.keys({ where: { thread_id: own.map(({ thread_id }) => thread_id).filter((id) => !keptIds.has(id)) } }),
    store.messages.find({ where: { user_id: userId, thread_id: [...keptIds] } }),
  ])
  return {
    changes: [
      ...abandoned.map((key) => remove('messages', key)),
      ...sent.map((message) => save('messages', { ...message, user_id: '', client_id: '' })),
      ...kept.map((side) => save('conversations', { ...side, other_id: `${GONE}${side.thread_id}` })),
      ...own.map(({ id }) => remove('conversations', id)),
      ...others.filter(({ box }) => box === 'hidden').map(({ id }) => remove('conversations', id)),
    ],
    expected: [...stored('conversations', [...own, ...others]), ...stored('messages', sent)],
  }
}
