import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useGoogleButton } from '../use-google-button'

const { id, fetchSignInNonce } = vi.hoisted(() => ({
  id: { initialize: vi.fn(), renderButton: vi.fn() },
  fetchSignInNonce: vi.fn(),
}))
vi.mock('../../../app/google-access', () => ({ prepareGoogle: async () => ({ google: { id }, clientId: 'client' }) }))
vi.mock('../../../app/server-gateway', () => ({ fetchSignInNonce }))

afterEach(() => vi.useRealTimers())

it('gives Google the bound nonce, returns the raw one, and renews both', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  let count = 0
  fetchSignInNonce.mockImplementation(async () => ({ nonce: `raw-${++count}`, bound: `bound-${count}` }))
  const onIdentity = vi.fn()
  const { result, unmount } = renderHook(() => useGoogleButton(onIdentity))
  act(() => result.current.buttonRef(document.createElement('div')))
  await waitFor(() => expect(result.current.ready).toBe(true))
  const options = () => id.initialize.mock.lastCall![0]
  expect(options()).toMatchObject({ client_id: 'client', nonce: 'bound-1' })

  await act(() => vi.advanceTimersByTimeAsync(15 * 60_000))
  expect(options().nonce).toBe('bound-2')

  await act(async () => options().callback({ credential: 'token' }))
  expect(onIdentity).toHaveBeenCalledExactlyOnceWith({ credential: 'token', nonce: 'raw-2' })
  await waitFor(() => expect(options().nonce).toBe('bound-3'))

  unmount()
  await vi.advanceTimersByTimeAsync(60 * 60_000)
  expect(id.initialize).toHaveBeenCalledTimes(3)
})
