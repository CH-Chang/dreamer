import type { DreamView } from '@dreamer/core'
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AccessRequiredError } from '../../../shared/errors'
import { gateway } from '../../../stores/session'
import { createLocalApp, renderAt } from '../../../test/local-app'
import VideoNews from '../VideoNews'

const { fetchServer, uploadMedia } = vi.hoisted(() => ({ fetchServer: vi.fn(), uploadMedia: vi.fn() }))
vi.mock('../../../app/google-access', () => ({ driveScope: 'drive', vertexScope: 'vertex' }))
vi.mock('../../../app/server-gateway', () => ({ fetchServer }))
vi.mock('../../../app/drive-files', () => ({ uploadMedia, deleteMedia: vi.fn() }))

const clip = () =>
  Response.json({ done: true, response: { videos: [{ bytesBase64Encoded: btoa('clip'), mimeType: 'video/mp4' }] } })

describe('news of a video', () => {
  let app: ReturnType<typeof createLocalApp>
  let dream: DreamView

  const film = async () => {
    const { id } = await gateway().artworks.begin({ dreamId: dream.id, kind: 'video', mode: 'system', withCharacter: false })
    await app.claim('ann', id)
    await app.startVideo('ann', id)
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    fetchServer.mockImplementation(async () => clip())
    uploadMedia.mockResolvedValue('drive://clip')
    app = createLocalApp()
    app.signOut()
    await app.signIn('ann')
    dream = await app.dream('ann')
  })

  afterEach(() => vi.restoreAllMocks())

  it('collects a video started earlier from any page and tells once', async () => {
    await film()
    const { router } = renderAt('/calendar', <VideoNews />)
    expect(await screen.findByText('影片完成了')).toBeInTheDocument()
    expect(await gateway().artworks.listMine()).toMatchObject([{ status: 'done', url: 'drive://clip' }])
    await userEvent.click(screen.getByRole('link', { name: '去看看' }))
    expect(router.state.location.pathname).toBe(`/dream/${dream.id}`)
    await waitFor(() => expect(screen.queryByText('影片完成了')).not.toBeInTheDocument())
  })

  it('stays silent on the page of the dream', async () => {
    await film()
    renderAt(`/dream/${dream.id}`, <VideoNews />)
    await waitFor(async () => expect(await gateway().artworks.listMine()).toMatchObject([{ status: 'done' }]))
    expect(screen.queryByText('影片完成了')).not.toBeInTheDocument()
  })

  it('looks again when the app returns to the front', async () => {
    renderAt('/calendar', <VideoNews />)
    await film()
    expect(fetchServer).not.toHaveBeenCalled()
    const later = Date.now() + 61_000
    vi.spyOn(Date, 'now').mockReturnValue(later)
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(await screen.findByText('影片完成了')).toBeInTheDocument()
  })

  it('says when a finished video needs a permission', async () => {
    uploadMedia.mockRejectedValue(new AccessRequiredError())
    await film()
    renderAt('/calendar', <VideoNews />)
    expect(await screen.findByText('影片需要你的授權才能繼續')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '關閉通知' }))
    await waitFor(() => expect(screen.queryByText('影片需要你的授權才能繼續')).not.toBeInTheDocument())
  })
})
