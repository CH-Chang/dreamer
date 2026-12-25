import type { ArtworkView } from '@dreamer/core'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FeedMedia } from '../FeedMedia'
import { frameRatio } from '../frame-ratio'

vi.mock('../../../shared/media/media-cache', () => ({ loadMedia: async () => new Blob(['x']) }))

const artwork = { id: 'a', kind: 'video', url: 'drive://clip' } as ArtworkView
const media = (playing: boolean, onToggle = () => {}) => (
  <FeedMedia artwork={artwork} title="鯨" playing={playing} muted onToggle={onToggle} />
)

describe('feed media', () => {
  const play = vi.fn(async () => {})
  const pause = vi.fn()

  beforeEach(() => {
    HTMLImageElement.prototype.decode = async () => {}
    Object.assign(HTMLMediaElement.prototype, { play, pause })
  })

  it('plays only while it may and offers the opposite', async () => {
    const onToggle = vi.fn()
    const { rerender } = render(media(true, onToggle))
    await userEvent.click(await screen.findByRole('button', { name: '暫停' }))
    expect(onToggle).toHaveBeenCalled()
    expect(play).toHaveBeenCalledTimes(1)
    rerender(media(false))
    expect(pause).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: '播放' })).toBeInTheDocument()
  })

  it('keeps a frame that fits the screen for pictures of any shape', () => {
    expect([0.1, 0.75, 5].map(frameRatio)).toEqual([0.5, 0.75, 1.6])
  })
})
