import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSession } from '../../../stores/session'
import { RequestError } from '../../../shared/errors'
import { createLocalApp, renderAt } from '../../../test/local-app'
import MessagesPage from '../MessagesPage'

const { fetchServer, cover, uncover, steps } = vi.hoisted(() => {
  const steps: string[] = []
  return {
    steps,
    fetchServer: vi.fn(),
    cover: vi.fn(async () => void steps.push('cover')),
    uncover: vi.fn(async () => void steps.push('uncover')),
  }
})
vi.mock('../../../app/google-access', () => ({ driveScope: 'drive', findToken: () => undefined, prepareGoogle: async () => {} }))
vi.mock('../../../app/drive-files', () => ({ uploadMedia: vi.fn(), deleteMedia: vi.fn() }))
vi.mock('../../../app/server-gateway', () => ({ fetchConfig: vi.fn(async () => ({})), fetchServer }))
vi.mock('../../../platform/native', async (original) => ({ ...(await original<object>()), isNative: true }))
vi.mock('../../../platform/native/screenshots-plugin', () => ({ Screenshots: { cover, uncover } }))
vi.mock('../../../platform/native/microphone', () => ({
  openMicrophoneSettings: vi.fn(),
  useMicrophone: () => false,
}))

const photo = () => screen.queryByRole('img', { name: '只能看一次的照片' })
const sealed = () => screen.findByRole('button', { name: /只能看一次的照片/ })
const openPhoto = async () => {
  await userEvent.click(await sealed())
  await userEvent.click(await screen.findByRole('button', { name: '打開照片' }))
}

describe('photo that can be seen once', () => {
  let app: ReturnType<typeof createLocalApp>
  const revoke = vi.fn()

  const show = () =>
    renderAt(
      '/messages/bob',
      <Routes>
        <Route path="/messages/:handle?" element={<MessagesPage />} />
      </Routes>,
    )

  const stateNow = async () => (await app.as('ann').messages.list('bob')).items[0].attachment?.once

  beforeEach(async () => {
    vi.clearAllMocks()
    steps.length = 0
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:once')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revoke)
    fetchServer.mockReset().mockImplementation(async () => new Response('x'))
    app = createLocalApp()
    await app.register('bob')
    await app.signIn('ann')
    await app.befriend('ann', 'bob')
    app.attachments.set('drive://moon', 'image')
    await app.as('bob').messages.send({
      handle: 'ann',
      clientId: 'once',
      text: '',
      attachment: { kind: 'image', url: 'drive://moon', name: 'moon.webp', size: 1, once: true },
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('opens once under a cover and leaves nothing behind', async () => {
    show()
    await userEvent.click(await sealed())
    expect(await screen.findByText(/打開後只能看這一次/)).toBeInTheDocument()
    expect(await stateNow()).toBe('waiting')
    await userEvent.click(screen.getByRole('button', { name: '打開照片' }))
    await waitFor(() => expect(photo()).toHaveAttribute('src', 'blob:once'))
    expect(fetchServer).toHaveBeenCalledExactlyOnceWith('media/moon', expect.objectContaining({ method: 'GET' }))
    expect(steps).toEqual(['cover'])
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(photo()).not.toBeInTheDocument())
    expect(revoke).toHaveBeenCalledWith('blob:once')
    await waitFor(() => expect(steps).toEqual(['cover', 'uncover']))
    await waitFor(async () => expect(await sealed()).toHaveTextContent('你看過了'))
    await userEvent.click(await sealed())
    expect(screen.queryByRole('button', { name: '打開照片' })).not.toBeInTheDocument()
  })

  it('stays sealed when the screen can not be covered', async () => {
    cover.mockRejectedValueOnce(new Error('no window'))
    show()
    await openPhoto()
    expect(await screen.findByRole('button', { name: '重試' })).toBeInTheDocument()
    expect(await stateNow()).toBe('waiting')
    await waitFor(() => expect(uncover).toHaveBeenCalled())
  })

  it('says that another device opened it', async () => {
    show()
    await sealed()
    const [{ id }] = (await app.as('ann').messages.list('bob')).items
    await app.as('ann').messages.openOnce(id, crypto.randomUUID())
    await openPhoto()
    expect(await screen.findByText('這張照片已經看過了')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '重試' })).not.toBeInTheDocument()
    expect(fetchServer).not.toHaveBeenCalled()
  })

  it('asks with the same key when the answer was lost', async () => {
    const working = app.as('ann')
    const keys: string[] = []
    const openOnce = async (id: string, key: string) => {
      keys.push(key)
      const answer = await working.messages.openOnce(id, key)
      if (keys.length === 1) throw new RequestError(0, '無法連線')
      return answer
    }
    show()
    await sealed()
    useSession.setState({ gateway: { ...working, messages: new Proxy(working.messages, { get: (target, name) => (name === 'openOnce' ? openOnce : target[name as keyof typeof target]) }) } })
    await openPhoto()
    await userEvent.click(await screen.findByRole('button', { name: '重試' }))
    await waitFor(() => expect(photo()).toBeInTheDocument())
    expect(keys).toHaveLength(2)
    expect(keys[1]).toBe(keys[0])
  })

  it('breaks the seal of a photo beyond the newest page', async () => {
    for (let index = 0; index < 35; index++) {
      await app.as('bob').messages.send({ handle: 'ann', clientId: `new-${index}`, text: `第 ${index} 則` })
    }
    show()
    await openPhoto()
    await waitFor(() => expect(photo()).toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: '關閉' }))
    await waitFor(async () => expect(await sealed()).toHaveTextContent('你看過了'))
  })

  it('keeps loading through a lost connection', async () => {
    fetchServer.mockRejectedValueOnce(new RequestError(0, '無法連線'))
    show()
    await openPhoto()
    await waitFor(() => expect(photo()).toBeInTheDocument())
    expect(fetchServer).toHaveBeenCalledTimes(2)
  })

  it('gives up after a minute', async () => {
    fetchServer.mockRejectedValue(new RequestError(0, '無法連線'))
    show()
    await userEvent.click(await sealed())
    const button = await screen.findByRole('button', { name: '打開照片' })
    vi.useFakeTimers()
    fireEvent.click(button)
    await act(() => vi.waitFor(() => expect(fetchServer).toHaveBeenCalled()))
    await act(() => vi.advanceTimersByTimeAsync(62_000))
    expect(screen.getByText('照片來不及載入，已經不能再看')).toBeInTheDocument()
    expect(steps).toEqual(['cover', 'uncover'])
  })

  it('stops loading when it is closed', async () => {
    let signal: AbortSignal | undefined
    fetchServer.mockImplementation((_path, input) => {
      signal = input.signal
      return new Promise((_resolve, reject) => signal!.addEventListener('abort', () => reject(signal!.reason)))
    })
    show()
    await openPhoto()
    await waitFor(() => expect(signal).toBeDefined())
    await userEvent.click(screen.getByRole('button', { name: '關閉' }))
    expect(signal!.aborted).toBe(true)
    await waitFor(() => expect(steps).toEqual(['cover', 'uncover']))
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('disappears at once with the page and stays covered until it is back', async () => {
    show()
    await openPhoto()
    await waitFor(() => expect(photo()).toBeInTheDocument())
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(photo()).not.toBeInTheDocument()
    expect(revoke).toHaveBeenCalledWith('blob:once')
    expect(steps).toEqual(['cover'])
    hidden.mockReturnValue(false)
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    await waitFor(() => expect(steps).toEqual(['cover', 'uncover']))
  })

  it('ends when the page is left', async () => {
    const { unmount } = show()
    await openPhoto()
    await waitFor(() => expect(photo()).toBeInTheDocument())
    unmount()
    expect(revoke).toHaveBeenCalledWith('blob:once')
    await waitFor(() => expect(steps).toEqual(['cover', 'uncover']))
  })
})
