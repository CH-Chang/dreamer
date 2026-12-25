import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createLocalApp } from '../../../test/local-app'
import { useMediaUrl } from '../use-media-url'

const fetchServer = vi.hoisted(() => vi.fn())
vi.mock('../../../app/server-gateway', () => ({ fetchServer }))

describe('useMediaUrl', () => {
  beforeEach(async () => {
    fetchServer.mockReset().mockImplementation(async () => new Response('picture'))
    const app = createLocalApp()
    app.signOut()
    await app.signIn('ann')
  })

  it('reads a Drive file through the server once', async () => {
    const first = renderHook(() => useMediaUrl('drive://file'))
    await waitFor(() => expect(first.result.current.src).toBe('blob:media'))
    const second = renderHook(() => useMediaUrl('drive://file'))
    await waitFor(() => expect(second.result.current.src).toBe('blob:media'))
    expect(fetchServer).toHaveBeenCalledTimes(1)
    expect(fetchServer).toHaveBeenCalledWith('media/file', { method: 'GET' })
  })

  it('leaves other addresses as they are', () => {
    const { result } = renderHook(() => useMediaUrl('https://example.com/a.png'))
    expect(result.current.src).toBe('https://example.com/a.png')
    expect(fetchServer).not.toHaveBeenCalled()
  })

  it('loads again after a failure', async () => {
    fetchServer.mockRejectedValueOnce(new Error('down'))
    const { result } = renderHook(() => useMediaUrl('drive://broken'))
    await waitFor(() => expect(result.current.error).toEqual(new Error('down')))
    act(() => result.current.retry())
    await waitFor(() => expect(result.current.src).toBe('blob:media'))
  })
})
