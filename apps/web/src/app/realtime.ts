import { cleanPhotosLater, watchSpentPhotos } from '../features/messages/spent-photos'
import { refreshResources } from '../shared/resource'
import {
  matchKey,
  openConversation,
  refreshAfterUnsend,
  refreshConversation,
  refreshMessages,
  refreshThread,
  refreshUnread,
} from '../stores/messages'
import { fetchRealtimeAddress } from './server-gateway'

type Signal =
  | { type: 'message' | 'read' | 'unsend' | 'request' | 'follow'; handle: string }
  | { type: 'match'; code: string }

const PING_MS = 30_000
const ANSWER_MS = 10_000
const HIDDEN_MS = 5 * 60_000
const FIRST_PAUSE_MS = 1000
const LONGEST_PAUSE_MS = 60_000
const OPEN_POLL_MS = 5000
const POLL_MS = 60_000

function receive(signal: Signal) {
  if (signal.type === 'match') {
    void refreshUnread()
    refreshConversation(matchKey(signal.code))
    return
  }
  const { type, handle } = signal
  if (type === 'read') {
    cleanPhotosLater()
    if (openConversation() === handle) void refreshThread(handle)
    return
  }
  if (type === 'follow') refreshResources('author/', 'social/')
  else void refreshUnread()
  if (type === 'unsend') refreshAfterUnsend(handle)
  else refreshConversation(handle)
}

// A signal only says that something changed. What changed is asked for through the gateway.
export function startRealtime(): () => void {
  let socket: WebSocket | null = null
  let isLive = false
  let isOffered = true
  let isConnecting = false
  let isStopped = false
  let attempts = 0
  let polledAt = Date.now()
  let pinging: ReturnType<typeof setInterval> | undefined
  let answering: ReturnType<typeof setTimeout> | undefined
  let retrying: ReturnType<typeof setTimeout> | undefined
  let hiding: ReturnType<typeof setTimeout> | undefined

  const drop = () => {
    clearInterval(pinging)
    clearTimeout(answering)
    const dropped = socket
    socket = null
    isLive = false
    dropped?.close()
  }

  const retry = () => {
    drop()
    if (isStopped || document.hidden) return
    const pause = Math.min(LONGEST_PAUSE_MS, FIRST_PAUSE_MS * 2 ** attempts++)
    clearTimeout(retrying)
    retrying = setTimeout(connect, pause * (0.5 + Math.random() / 2))
  }

  const probe = () => {
    if (!isLive) return
    socket!.send('ping')
    clearTimeout(answering)
    answering = setTimeout(retry, ANSWER_MS)
  }

  function listen(opened: WebSocket) {
    socket = opened
    opened.onopen = () => {
      if (socket !== opened) return
      isLive = true
      pinging = setInterval(probe, PING_MS)
      probe()
      refreshMessages()
    }
    opened.onmessage = ({ data }) => {
      if (socket !== opened) return
      clearTimeout(answering)
      attempts = 0
      if (data !== 'pong') receive(JSON.parse(data))
    }
    opened.onclose = () => {
      if (socket === opened) retry()
    }
  }

  async function connect() {
    clearTimeout(retrying)
    if (isStopped || isConnecting || socket || !isOffered || document.hidden) return
    isConnecting = true
    try {
      const address = await fetchRealtimeAddress()
      isOffered = address !== null
      if (address && !isStopped) listen(new WebSocket(address))
    } catch {
      retry()
    } finally {
      isConnecting = false
    }
  }

  const poll = () => {
    if (isLive || document.hidden) return
    const handle = openConversation()
    if (Date.now() - polledAt >= POLL_MS) {
      polledAt = Date.now()
      refreshMessages()
    } else if (handle) void refreshThread(handle)
  }

  const reconnect = () => {
    attempts = 0
    void connect()
  }

  const onVisibilityChange = () => {
    clearTimeout(hiding)
    if (document.hidden) {
      hiding = setTimeout(drop, HIDDEN_MS)
      return
    }
    refreshMessages()
    probe()
    reconnect()
  }

  const stopCleaning = watchSpentPhotos()
  refreshMessages()
  void connect()
  const polling = setInterval(poll, OPEN_POLL_MS)
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('online', reconnect)

  return () => {
    isStopped = true
    stopCleaning()
    drop()
    clearInterval(polling)
    clearTimeout(retrying)
    clearTimeout(hiding)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    window.removeEventListener('online', reconnect)
  }
}
