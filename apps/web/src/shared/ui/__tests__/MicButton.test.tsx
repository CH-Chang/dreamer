import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MicButton } from '../MicButton'

class FakeRecognition {
  static all: FakeRecognition[] = []
  start = vi.fn()
  stop = vi.fn()
  onerror?: (event: { error: string }) => void
  constructor() {
    FakeRecognition.all.push(this)
  }
}

describe('MicButton', () => {
  beforeEach(() => {
    FakeRecognition.all = []
    vi.stubGlobal('SpeechRecognition', FakeRecognition)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('stops listening when unmounted', async () => {
    const { unmount } = render(<MicButton onTranscript={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: '開始語音輸入' }))
    unmount()
    expect(FakeRecognition.all[0].stop).toHaveBeenCalledOnce()
  })

  it('shows the error and can start again', async () => {
    render(<MicButton onTranscript={() => {}} />)
    await userEvent.click(screen.getByRole('button'))
    act(() => FakeRecognition.all[0].onerror?.({ error: 'not-allowed' }))
    expect(screen.getByRole('alert')).toHaveTextContent('麥克風權限被拒。請在瀏覽器的網站設定允許麥克風')
    await userEvent.click(screen.getByRole('button', { name: '開始語音輸入' }))
    expect(FakeRecognition.all).toHaveLength(2)
    expect(screen.getByRole('button', { name: '停止錄音' })).toHaveAttribute('aria-pressed', 'true')
  })
})
