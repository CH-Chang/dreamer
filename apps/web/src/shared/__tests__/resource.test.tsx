import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createLocalApp } from '../../test/local-app'
import { changeResource, setResource, useResource } from '../resource'

const deferred = <T,>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => (resolve = done))
  return { promise, resolve }
}

describe('useResource', () => {
  beforeEach(() => createLocalApp().signOut())

  it('shows an error and loads again on request', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue('dream')
    const { result } = renderHook(() => useResource('retry', load))
    await waitFor(() => expect(result.current.error).toEqual(new Error('down')))
    act(() => result.current.reload())
    await waitFor(() => expect(result.current).toMatchObject({ data: 'dream', error: null, loading: false }))
  })

  it('ignores a response that is older than what was set', async () => {
    const answer = deferred<string>()
    const { result } = renderHook(() => useResource('stale', () => answer.promise))
    act(() => setResource('stale', 'new'))
    await act(async () => answer.resolve('old'))
    expect(result.current.data).toBe('new')
  })

  it('shows a change right away', async () => {
    const { result } = renderHook(() => useResource('change', async () => [1]))
    await waitFor(() => expect(result.current.data).toEqual([1]))
    act(() => changeResource<number[]>('change', (list) => [...list, 2]))
    expect(result.current.data).toEqual([1, 2])
  })

  it('drops the data of the previous account', async () => {
    const app = createLocalApp()
    await app.signIn('ann')
    const load = vi.fn().mockResolvedValueOnce('of ann').mockResolvedValue('of nobody')
    const { result } = renderHook(() => useResource('account', load))
    await waitFor(() => expect(result.current.data).toBe('of ann'))
    act(() => app.signOut())
    expect(result.current.data).toBeUndefined()
    await waitFor(() => expect(result.current.data).toBe('of nobody'))
  })
})
