import type { Attachment, ConversationView, MatchChat, MessageBox, MessageView, OnceState, UnreadCounts } from '@dreamer/core'
import { create } from 'zustand'
import { refreshResources } from '../shared/resource'
import { gateway, onAccountChange, viewerId } from './session'

export interface ConversationList {
  items: ConversationView[]
  cursor: string | null
  loaded: boolean
  loading: boolean
  error: unknown
}

export interface Thread {
  conversation: ConversationView | null
  // Set instead of the conversation while both are anonymous.
  chat: MatchChat | null
  // Newest first, as the gateway gives them.
  items: MessageView[]
  cursor: string | null
  loadingOlder: boolean
  error: unknown
}

interface MessagesState {
  unread: UnreadCounts
  boxes: Record<MessageBox, ConversationList>
  threads: Record<string, Thread>
}

const noList: ConversationList = { items: [], cursor: null, loaded: false, loading: false, error: null }
export const noThread: Thread = { conversation: null, chat: null, items: [], cursor: null, loadingOlder: false, error: null }

const empty: MessagesState = {
  unread: { open: 0, requests: 0, matches: 0 },
  boxes: { open: noList, requests: noList },
  threads: {},
}

export const useMessages = create<MessagesState>()(() => empty)

const watched: { box: MessageBox | null; handle: string | null } = { box: null, handle: null }
const running = new Map<string, Promise<void>>()
const wantedAgain = new Set<string>()
const wholeThreads = new Set<string>()
const versions = new Map<string, number>()
const readMessages = new Map<string, string>()

onAccountChange(() => {
  running.clear()
  wantedAgain.clear()
  wholeThreads.clear()
  readMessages.clear()
  useMessages.setState(empty)
})

// The code of an anonymous chat stands in for the handle, and no handle can look like this.
const MATCH = 'match:'
export const matchKey = (code: string) => MATCH + code
const isMatch = (key: string) => key.startsWith(MATCH)

export function channelOf(key: string) {
  const { messages, matching } = gateway()
  if (!isMatch(key)) {
    return {
      open: async () => ({ conversation: await messages.open(key) }),
      list: (cursor?: string) => messages.list(key, cursor),
      read: (id: string) => messages.read(key, id),
      send: (clientId: string, text: string, attachment: Attachment | null) =>
        messages.send({ handle: key, clientId, text, attachment }),
    }
  }
  const code = key.slice(MATCH.length)
  return {
    open: async () => ({ chat: await matching.chat(code) }),
    list: (cursor?: string) => matching.messages(code, cursor),
    read: (id: string) => matching.read(code, id),
    send: (clientId: string, text: string) => matching.send({ code, clientId, text }),
  }
}

export const openConversation = () => watched.handle

const threadOf = (handle: string) => useMessages.getState().threads[handle] ?? noThread

const changeThread = (handle: string, fields: Partial<Thread>) =>
  useMessages.setState(({ threads }) => ({ threads: { ...threads, [handle]: { ...threadOf(handle), ...fields } } }))

const changeBox = (box: MessageBox, fields: Partial<ConversationList>) =>
  useMessages.setState(({ boxes }) => ({ boxes: { ...boxes, [box]: { ...boxes[box], ...fields } } }))

const versionOf = (handle: string) => versions.get(handle) ?? 0

function changeMessages(handle: string, change: (items: MessageView[]) => MessageView[]) {
  versions.set(handle, versionOf(handle) + 1)
  changeThread(handle, { items: change(threadOf(handle).items) })
}

// An answer already on its way may be older than the reason for asking, so asking again repeats it once.
function once(key: string, work: () => Promise<void>): Promise<void> {
  const current = running.get(key)
  if (current) {
    wantedAgain.add(key)
    return current
  }
  const run = (async () => {
    do {
      wantedAgain.delete(key)
      await work()
    } while (wantedAgain.has(key))
  })().finally(() => {
    if (running.get(key) === run) running.delete(key)
  })
  running.set(key, run)
  return run
}

export const refreshUnread = () =>
  once('unread', async () => {
    const viewer = viewerId()
    const unread = await gateway()
      .messages.unread()
      .catch(() => null)
    if (unread && viewerId() === viewer) useMessages.setState({ unread })
  })

export const refreshBox = (box: MessageBox) =>
  once(`box/${box}`, async () => {
    const viewer = viewerId()
    changeBox(box, { loading: true, error: null })
    try {
      const { items, nextCursor } = await gateway().messages.conversations(box)
      if (viewerId() !== viewer) return
      const known = useMessages.getState().boxes[box]
      const handles = new Set(items.map(({ person }) => person.handle))
      const oldest = items.at(-1)?.updated_at ?? ''
      const older = nextCursor
        ? known.items.filter(({ person, updated_at }) => !handles.has(person.handle) && updated_at <= oldest)
        : []
      changeBox(box, {
        items: [...items, ...older],
        cursor: older.length ? known.cursor : nextCursor,
        loaded: true,
        loading: false,
      })
    } catch (error) {
      if (viewerId() === viewer) changeBox(box, { error, loading: false })
    }
  })

export async function loadMoreConversations(box: MessageBox) {
  const { cursor, loading } = useMessages.getState().boxes[box]
  if (!cursor || loading) return
  const viewer = viewerId()
  changeBox(box, { loading: true, error: null })
  try {
    const { items, nextCursor } = await gateway().messages.conversations(box, cursor)
    if (viewerId() !== viewer) return
    const known = useMessages.getState().boxes[box]
    if (known.cursor !== cursor) return changeBox(box, { loading: false })
    const handles = new Set(known.items.map(({ person }) => person.handle))
    changeBox(box, {
      items: [...known.items, ...items.filter(({ person }) => !handles.has(person.handle))],
      cursor: nextCursor,
      loading: false,
    })
  } catch (error) {
    if (viewerId() === viewer) changeBox(box, { error, loading: false })
  }
}

function joinOlder({ items: known, cursor: knownCursor }: Thread, items: MessageView[], cursor: string | null) {
  const ids = new Set(items.map(({ id }) => id))
  if (!cursor || !known.some(({ id }) => ids.has(id))) return { items, cursor }
  const oldest = items.at(-1)!.created_at
  const older = known.filter(({ id, created_at }) => !ids.has(id) && created_at <= oldest)
  return { items: [...items, ...older], cursor: older.length ? knownCursor : cursor }
}

export const refreshThread = (handle: string) =>
  once(`thread/${handle}`, async () => {
    const viewer = viewerId()
    const version = versionOf(handle)
    const wanted = wholeThreads.delete(handle) ? threadOf(handle).items.length : 0
    const channel = channelOf(handle)
    try {
      const [opened, first] = await Promise.all([channel.open(), channel.list()])
      let { items, nextCursor } = first
      while (nextCursor && items.length < wanted) {
        const page = await channel.list(nextCursor)
        items = [...items, ...page.items]
        nextCursor = page.nextCursor
      }
      if (viewerId() !== viewer) return
      if (versionOf(handle) !== version) wantedAgain.add(`thread/${handle}`)
      else changeThread(handle, { ...opened, error: null, ...joinOlder(threadOf(handle), items, nextCursor) })
    } catch (error) {
      if (viewerId() === viewer) changeThread(handle, { error })
    }
  })

export async function loadOlder(handle: string) {
  const { cursor, loadingOlder } = threadOf(handle)
  if (!cursor || loadingOlder) return
  const viewer = viewerId()
  changeThread(handle, { loadingOlder: true })
  const page = await channelOf(handle)
    .list(cursor)
    .catch(() => null)
  if (viewerId() !== viewer) return
  const { items, cursor: current } = threadOf(handle)
  if (!page || current !== cursor) return changeThread(handle, { loadingOlder: false })
  const ids = new Set(items.map(({ id }) => id))
  changeThread(handle, {
    items: [...items, ...page.items.filter(({ id }) => !ids.has(id))],
    cursor: page.nextCursor,
    loadingOlder: false,
  })
}

export function refreshConversation(handle: string) {
  if (watched.handle === handle) void refreshThread(handle)
  if (isMatch(handle)) refreshResources('matching/')
  else if (watched.box) void refreshBox(watched.box)
}

export function refreshMessages() {
  void refreshUnread()
  refreshResources('matching/')
  if (watched.box) void refreshBox(watched.box)
  if (watched.handle) void refreshThread(watched.handle)
}

export function refreshAfterUnsend(handle: string) {
  wholeThreads.add(handle)
  refreshConversation(handle)
}

export function watchBox(box: MessageBox) {
  watched.box = box
  void refreshBox(box)
  return () => {
    if (watched.box === box) watched.box = null
  }
}

export function watchConversation(handle: string) {
  watched.handle = handle
  void refreshThread(handle)
  return () => {
    if (watched.handle === handle) watched.handle = null
  }
}

export function rememberMessage(handle: string, message: MessageView) {
  changeMessages(handle, (items) => [message, ...items.filter(({ id }) => id !== message.id)])
  refreshConversation(handle)
}

export function forgetMessage(handle: string, id: string) {
  changeMessages(handle, (items) => items.filter((item) => item.id !== id))
  refreshConversation(handle)
}

// The newest page may no longer hold this message.
export const rememberOnce = (handle: string, id: string, once: OnceState) =>
  changeMessages(handle, (items) =>
    items.map((item) => (item.id === id && item.attachment ? { ...item, attachment: { ...item.attachment, once } } : item)),
  )

export function rememberConversation(conversation: ConversationView) {
  const { handle } = conversation.person
  versions.set(handle, versionOf(handle) + 1)
  changeThread(handle, { conversation })
  refreshMessages()
}

export function rememberChat(chat: MatchChat) {
  const key = matchKey(chat.code)
  versions.set(key, versionOf(key) + 1)
  changeThread(key, { chat })
  refreshMessages()
}

export function forgetConversation(handle: string) {
  versions.set(handle, versionOf(handle) + 1)
  useMessages.setState(({ threads: { [handle]: _removed, ...threads }, boxes }) => {
    const without = (list: ConversationList) => ({
      ...list,
      items: list.items.filter(({ person }) => person.handle !== handle),
    })
    return { threads, boxes: { open: without(boxes.open), requests: without(boxes.requests) } }
  })
  void refreshUnread()
}

export async function markRead(handle: string) {
  const { conversation, chat, items } = threadOf(handle)
  const latest = items.find(({ is_mine }) => !is_mine)
  if (!(conversation ?? chat)?.unread || !latest || readMessages.get(handle) === latest.id) return
  readMessages.set(handle, latest.id)
  try {
    await channelOf(handle).read(latest.id)
    void refreshUnread()
    if (isMatch(handle)) refreshResources('matching/chats')
    else if (watched.box) void refreshBox(watched.box)
  } catch {
    readMessages.delete(handle)
  }
}
