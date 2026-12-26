import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const messages = vi.hoisted(() => ({
  matchKey: (code: string) => `match:${code}`,
  openConversation: vi.fn((): string | null => null),
  refreshAfterUnsend: vi.fn(),
  refreshConversation: vi.fn(),
  refreshMessages: vi.fn(),
  refreshThread: vi.fn(),
  refreshUnread: vi.fn(),
}))
const photos = vi.hoisted(() => ({ cleanPhotosLater: vi.fn(), watchSpentPhotos: vi.fn(() => () => {}) }))
const fetchRealtimeAddress = vi.hoisted(() => vi.fn())
const refreshResources = vi.hoisted(() => vi.fn())
vi.mock('../../stores/messages', () => messages)
vi.mock('../../features/messages/spent-photos', () => photos)
vi.mock('../server-gateway', () => ({ fetchRealtimeAddress }))
vi.mock('../../shared/resource', () => ({ refreshResources }))

import { startRealtime } from '../realtime'

class FakeSocket {
  static opened: FakeSocket[] = []
  onopen?: () => void
  onmessage?: (event: { data: string }) => void
  onclose?: () => void
  send = vi.fn()
  close = vi.fn()
  constructor(readonly url: string) {
    FakeSocket.opened.push(this)
  }
}

const sockets = FakeSocket.opened
const settle = () => vi.advanceTimersByTimeAsync(0)

function hide(isHidden: boolean) {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(isHidden)
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('realtime', () => {
  let stop: () => void

  const open = async () => {
    await settle()
    const socket = sockets.at(-1)!
    socket.onopen!()
    socket.onmessage!({ data: 'pong' })
    vi.clearAllMocks()
    return socket
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(1)
    vi.stubGlobal('WebSocket', FakeSocket)
    sockets.length = 0
    fetchRealtimeAddress.mockReset().mockResolvedValue('wss://dreamer.example/api/realtime?ticket=1')
    messages.openConversation.mockReturnValue(null)
    stop = startRealtime()
  })

  afterEach(() => {
    stop()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('asks for what each signal is about', async () => {
    const socket = await open()
    const send = (type: string) => socket.onmessage!({ data: JSON.stringify({ type, handle: 'bob' }) })
    send('message')
    expect(messages.refreshConversation).toHaveBeenCalledWith('bob')
    expect(messages.refreshUnread).toHaveBeenCalledTimes(1)
    send('unsend')
    expect(messages.refreshAfterUnsend).toHaveBeenCalledWith('bob')
    send('read')
    expect(messages.refreshThread).not.toHaveBeenCalled()
    expect(photos.cleanPhotosLater).toHaveBeenCalledTimes(1)
    messages.openConversation.mockReturnValue('bob')
    send('read')
    expect(messages.refreshThread).toHaveBeenCalledWith('bob')
    send('follow')
    expect(refreshResources).toHaveBeenCalledWith('author/', 'social/')
  })

  it('asks for an anonymous chat by its code', async () => {
    const socket = await open()
    socket.onmessage!({ data: JSON.stringify({ type: 'match', code: 'c1' }) })
    expect(messages.refreshUnread).toHaveBeenCalledTimes(1)
    expect(messages.refreshConversation).toHaveBeenCalledWith('match:c1')
  })

  it('does not poll while connected', async () => {
    await open()
    messages.openConversation.mockReturnValue('bob')
    await vi.advanceTimersByTimeAsync(20_000)
    expect(messages.refreshThread).not.toHaveBeenCalled()
  })

  it('polls when the server offers no connection', async () => {
    stop()
    fetchRealtimeAddress.mockResolvedValue(null)
    stop = startRealtime()
    await settle()
    vi.clearAllMocks()
    const known = sockets.length
    await vi.advanceTimersByTimeAsync(55_000)
    expect(messages.refreshMessages).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(5000)
    expect(messages.refreshMessages).toHaveBeenCalledTimes(1)
    messages.openConversation.mockReturnValue('bob')
    await vi.advanceTimersByTimeAsync(10_000)
    expect(messages.refreshThread).toHaveBeenCalledTimes(2)
    expect(sockets).toHaveLength(known)
    expect(fetchRealtimeAddress).not.toHaveBeenCalled()
  })

  it('reconnects with growing pauses', async () => {
    await settle()
    for (const pause of [1000, 2000, 4000]) {
      const count = sockets.length
      sockets.at(-1)!.onclose!()
      await vi.advanceTimersByTimeAsync(pause - 1)
      expect(sockets).toHaveLength(count)
      await vi.advanceTimersByTimeAsync(1)
      expect(sockets).toHaveLength(count + 1)
    }
  })

  it('leaves a connection that no longer answers', async () => {
    const socket = await open()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(socket.send).toHaveBeenCalledWith('ping')
    await vi.advanceTimersByTimeAsync(10_000)
    expect(socket.close).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    expect(sockets).toHaveLength(2)
  })

  it('closes after a long time in the background and comes back', async () => {
    const socket = await open()
    hide(true)
    for (let minute = 0; minute < 5; minute++) {
      await vi.advanceTimersByTimeAsync(30_000)
      socket.onmessage!({ data: 'pong' })
      await vi.advanceTimersByTimeAsync(30_000)
      socket.onmessage!({ data: 'pong' })
    }
    expect(socket.close).toHaveBeenCalled()
    expect(sockets).toHaveLength(1)
    hide(false)
    await settle()
    expect(messages.refreshMessages).toHaveBeenCalled()
    expect(sockets).toHaveLength(2)
  })

  it('stays closed after it was stopped', async () => {
    const socket = await open()
    stop()
    socket.onclose!()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(sockets).toHaveLength(1)
  })
})
