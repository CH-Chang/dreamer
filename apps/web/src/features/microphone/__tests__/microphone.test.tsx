import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { topLayer } from '../../../platform/native/back-layers'
import { needsIntroduction, useMicrophone } from '../../../platform/native/microphone'
import { MicButton } from '../../../shared/ui/MicButton'
import MicrophoneIntro from '../MicrophoneIntro'
import { MicrophoneSetting } from '../MicrophoneSetting'

const { speech, listeners } = vi.hoisted(() => {
  window.Capacitor = { isNativePlatform: () => true }
  const listeners: Record<string, (event: object) => void> = {}
  return {
    listeners,
    speech: {
      isAvailable: vi.fn(async () => ({ available: true })),
      checkPermissions: vi.fn(async () => ({ microphone: 'prompt' })),
      requestPermissions: vi.fn(async () => ({ microphone: 'granted' })),
      openSettings: vi.fn(async () => {}),
      start: vi.fn(async (_options: { session: number; language: string }) => {}),
      stop: vi.fn(async () => {}),
      addListener: vi.fn(async (event: string, listener: (event: object) => void) => {
        listeners[event] = listener
      }),
    },
  }
})
vi.mock('../../../platform/native/speech-plugin', () => ({ Speech: speech }))

const needsIntro = () => needsIntroduction(useMicrophone.getState())
const session = () => speech.start.mock.lastCall![0].session
const send = (event: string, detail: object) => act(() => listeners[event]({ session: session(), ...detail }))
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

describe('microphone in the app', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    useMicrophone.setState({ available: true, permission: 'prompt', introduced: false })
  })

  it('asks from the introduction and shows it once', async () => {
    render(<MicrophoneIntro />)
    expect(needsIntro()).toBe(true)
    await press('允許使用麥克風')
    await waitFor(() => expect(useMicrophone.getState()).toMatchObject({ introduced: true, permission: 'granted' }))
    expect(localStorage.getItem('dreamer_microphone_introduced')).toBe('true')
  })

  it.each([
    ['the button', () => press('之後再說')],
    ['the back button', async () => act(() => topLayer()!.close())],
  ])('is skipped with %s without asking', async (_, skip) => {
    render(<MicrophoneIntro />)
    await skip()
    expect(needsIntro()).toBe(false)
    expect(speech.requestPermissions).not.toHaveBeenCalled()
  })

  it('has no introduction or button without a recognizer', () => {
    useMicrophone.setState({ available: false })
    const { container } = render(<MicButton onTranscript={() => {}} />)
    expect(container).toBeEmptyDOMElement()
    expect(needsIntro()).toBe(false)
  })

  it('asks on the first press, listens again after each result and keeps the last words', async () => {
    const onTranscript = vi.fn()
    render(<MicButton onTranscript={onTranscript} />)
    await press('開始語音輸入')
    await waitFor(() => expect(speech.start).toHaveBeenCalledOnce())
    expect(speech.requestPermissions).toHaveBeenCalledOnce()
    expect(speech.start.mock.lastCall![0].language).toBe('zh-TW')

    send('result', { text: '我夢', isFinal: false })
    expect(onTranscript).not.toHaveBeenCalled()
    send('result', { text: '我夢見海', isFinal: true })
    send('end', {})
    await waitFor(() => expect(speech.start).toHaveBeenCalledTimes(2))
    send('end', { error: 'no-speech' })
    await waitFor(() => expect(speech.start).toHaveBeenCalledTimes(3))

    await press('停止錄音')
    await waitFor(() => expect(speech.stop).toHaveBeenCalledOnce())
    send('result', { text: '和鯨魚', isFinal: true })
    send('end', {})
    expect(onTranscript.mock.calls).toEqual([['我夢見海'], ['和鯨魚']])
    expect(speech.start).toHaveBeenCalledTimes(3)
  })

  it('stops when the app ends the session', async () => {
    render(<MicButton onTranscript={() => {}} />)
    await press('開始語音輸入')
    await waitFor(() => expect(speech.start).toHaveBeenCalledOnce())
    send('end', { error: 'aborted' })
    expect(screen.getByRole('button', { name: '開始語音輸入' })).toBeInTheDocument()
    expect(speech.start).toHaveBeenCalledOnce()
  })

  it('leads to the system settings after a permanent refusal and checks again on return', async () => {
    speech.requestPermissions.mockResolvedValueOnce({ microphone: 'denied' })
    render(<MicButton onTranscript={() => {}} />)
    await press('開始語音輸入')
    expect(await screen.findByRole('alert')).toHaveTextContent('麥克風權限已關閉')
    await press('開啟系統設定')
    await waitFor(() => expect(speech.openSettings).toHaveBeenCalledOnce())

    speech.checkPermissions.mockResolvedValueOnce({ microphone: 'granted' })
    document.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('can ask again after a first refusal', async () => {
    speech.requestPermissions.mockResolvedValueOnce({ microphone: 'prompt-with-rationale' })
    render(<MicButton onTranscript={() => {}} />)
    await press('開始語音輸入')
    expect(await screen.findByRole('alert')).toHaveTextContent('允許使用麥克風後才能語音輸入')
    expect(screen.queryByRole('button', { name: '開啟系統設定' })).not.toBeInTheDocument()
  })

  it('shows the state in settings', async () => {
    render(<MicrophoneSetting />)
    await userEvent.click(screen.getByRole('button', { name: /允許$/ }))
    expect(await screen.findByText(/已允許/)).toBeInTheDocument()
    act(() => useMicrophone.setState({ permission: 'denied' }))
    expect(screen.getByText('麥克風權限已關閉')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /系統設定$/ }))
    await waitFor(() => expect(speech.openSettings).toHaveBeenCalledOnce())
  })
})
