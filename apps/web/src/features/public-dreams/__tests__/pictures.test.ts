import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isPictureReady, usePicture } from '../pictures'

const MEGABYTE = 1024 * 1024
const loadMedia = vi.hoisted(() => vi.fn())
vi.mock('../../../shared/media/media-cache', () => ({ loadMedia }))

const show = (url: string) => renderHook(() => usePicture(url))

describe('pictures', () => {
  beforeEach(() => {
    HTMLImageElement.prototype.decode = async () => {}
    loadMedia.mockReset().mockImplementation(async () => ({ size: 5 * MEGABYTE }))
  })

  it('is there at once the second time', async () => {
    const first = show('drive://again')
    await waitFor(() => expect(first.result.current.picture).toBeTruthy())
    first.unmount()
    expect(show('drive://again').result.current.picture?.src).toBe('blob:media')
    expect(loadMedia).toHaveBeenCalledTimes(1)
  })

  it('lets go of the oldest unused pictures', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    const urls = ['drive://a', 'drive://b', 'drive://c']
    for (const url of urls) {
      const { result, unmount } = show(url)
      await waitFor(() => expect(result.current.picture).toBeTruthy())
      unmount()
    }
    expect(urls.map(isPictureReady)).toEqual([false, true, true])
    expect(revoke).toHaveBeenCalled()
  })

  it('reads a broken picture again on request', async () => {
    loadMedia.mockRejectedValueOnce(new Error('down'))
    const { result } = show('drive://broken')
    await waitFor(() => expect(result.current.error).toBeTruthy())
    result.current.retry()
    await waitFor(() => expect(result.current.picture).toBeTruthy())
    expect(result.current.error).toBeNull()
  })
})
