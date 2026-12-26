import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { takeMicrophone } from '../../../platform/microphone-use'
import { MAX_RECORDING_SECONDS, useRecorder } from '../use-recorder'

const track = { stop: vi.fn(), onended: null as (() => void) | null }
const stream = { getTracks: () => [track], getAudioTracks: () => [track] }
const getUserMedia = vi.fn()

class FakeRecorder {
  static isTypeSupported = (type: string) => type.startsWith('audio/webm')
  state = 'inactive'
  mimeType: string
  ondataavailable?: (event: { data: Blob }) => void
  onstop?: (event: Event) => void
  constructor(_stream: unknown, { mimeType }: { mimeType: string }) {
    this.mimeType = mimeType
  }
  start() {
    this.state = 'recording'
  }
  stop() {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob(['sound']) })
    this.onstop?.(new Event('stop'))
  }
}

describe('voice recorder', () => {
  const onRecorded = vi.fn()
  const record = async () => {
    const hook = renderHook(() => useRecorder(onRecorded))
    await act(() => hook.result.current.start())
    return hook
  }

  beforeEach(() => {
    vi.clearAllMocks()
    getUserMedia.mockReset().mockResolvedValue(stream)
    vi.stubGlobal('MediaRecorder', FakeRecorder)
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('hands over a recording and lets go of the microphone', async () => {
    const { result } = await record()
    expect(result.current.phase).toBe('recording')
    act(() => result.current.stop())
    expect(onRecorded).toHaveBeenCalledWith(expect.objectContaining({ kind: 'audio', seconds: 1 }))
    expect(onRecorded.mock.lastCall![0].blob.type).toBe('audio/webm')
    expect(track.stop).toHaveBeenCalled()
    expect(result.current.phase).toBe('idle')
  })

  it('throws a cancelled recording away', async () => {
    const { result } = await record()
    act(() => result.current.cancel())
    expect(onRecorded).not.toHaveBeenCalled()
    expect(track.stop).toHaveBeenCalled()
  })

  it('stops by itself after five minutes', async () => {
    vi.useFakeTimers()
    const { result } = await record()
    act(() => vi.advanceTimersByTime(MAX_RECORDING_SECONDS * 1000 + 500))
    expect(onRecorded).toHaveBeenCalledWith(expect.objectContaining({ seconds: MAX_RECORDING_SECONDS }))
    expect(result.current.phase).toBe('idle')
  })

  it('keeps the recording when speech input takes the microphone', async () => {
    await record()
    act(() => void takeMicrophone(() => {}))
    expect(onRecorded).toHaveBeenCalledTimes(1)
  })

  it('releases a microphone that opens after the page closed', async () => {
    let open = (_stream: unknown) => {}
    getUserMedia.mockReturnValue(new Promise((resolve) => (open = resolve)))
    const { result, unmount } = renderHook(() => useRecorder(onRecorded))
    act(() => void result.current.start())
    unmount()
    open(stream)
    await waitFor(() => expect(track.stop).toHaveBeenCalled())
    expect(onRecorded).not.toHaveBeenCalled()
  })

  it.each([
    ['NotAllowedError', /權限被拒/],
    ['NotFoundError', /找不到麥克風/],
  ])('explains %s', async (name, message) => {
    getUserMedia.mockRejectedValue(new DOMException('', name))
    const { result } = await record()
    expect(result.current).toMatchObject({ phase: 'idle', error: expect.stringMatching(message) })
  })
})
