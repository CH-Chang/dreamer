import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLocalApp } from '../../../test/local-app'
import { useSession } from '../../../stores/session'
import { useStoragePlace } from '../../../stores/storage-place'
import { cleanPhotos, cleanPhotosLater, watchSpentPhotos } from '../spent-photos'

const { deleteMedia, findToken } = vi.hoisted(() => ({ deleteMedia: vi.fn(), findToken: vi.fn() }))
vi.mock('../../../app/drive-files', () => ({ deleteMedia }))
vi.mock('../../../app/google-access', () => ({ driveScope: 'drive', findToken }))

describe('spent photos', () => {
  const messages = {
    spentPhotos: vi.fn(async () => [
      { id: 'one', url: 'drive://one' },
      { id: 'two', url: 'drive://two' },
    ]),
    forgetPhotos: vi.fn(async () => {}),
  }

  beforeEach(() => {
    vi.clearAllMocks()
    createLocalApp()
    useSession.setState({ gateway: { messages } as never })
    useStoragePlace.setState({ isGranted: false })
    findToken.mockReturnValue('token')
    deleteMedia.mockResolvedValue(true)
  })

  afterEach(() => vi.useRealTimers())

  it('forgets only what left the Drive', async () => {
    deleteMedia.mockResolvedValueOnce(false)
    await cleanPhotos()
    expect(messages.forgetPhotos).toHaveBeenCalledExactlyOnceWith(['two'])
  })

  it('tries again after a failure', async () => {
    messages.spentPhotos.mockRejectedValueOnce(new Error('offline'))
    await cleanPhotos()
    expect(deleteMedia).not.toHaveBeenCalled()
    await cleanPhotos()
    expect(messages.forgetPhotos).toHaveBeenCalledWith(['one', 'two'])
  })

  it('waits for access to the Drive', async () => {
    findToken.mockReturnValue(undefined)
    const stop = watchSpentPhotos()
    await cleanPhotos()
    expect(messages.spentPhotos).not.toHaveBeenCalled()
    findToken.mockReturnValue('token')
    useStoragePlace.setState({ isGranted: true })
    await vi.waitFor(() => expect(messages.forgetPhotos).toHaveBeenCalledTimes(1))
    stop()
  })

  it('leaves the receiver a minute to load', async () => {
    vi.useFakeTimers()
    cleanPhotosLater()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(messages.spentPhotos).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(5000)
    expect(messages.forgetPhotos).toHaveBeenCalledTimes(1)
  })
})
