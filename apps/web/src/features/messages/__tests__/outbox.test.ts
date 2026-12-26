import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NoticeError } from '../../../shared/errors'
import { gateway } from '../../../stores/session'
import { loadMedia } from '../../../shared/media/media-cache'
import { useMessages } from '../../../stores/messages'
import { createLocalApp } from '../../../test/local-app'
import { cancelUpload, discardMessage, moveFailed, retryMessage, sendMessage, useOutbox } from '../outbox'
import type { PreparedFile } from '../prepare-file'

const { authorize, uploadMedia, deleteMedia, fetchConfig, fetchServer } = vi.hoisted(() => ({
  fetchConfig: vi.fn(),
  fetchServer: vi.fn(),
  authorize: vi.fn(async () => {}),
  uploadMedia: vi.fn(),
  deleteMedia: vi.fn(async () => {}),
}))
vi.mock('../../../app/google-access', () => ({ authorize, driveScope: 'drive', prepareGoogle: async () => {} }))
vi.mock('../../../app/drive-files', () => ({ uploadMedia, deleteMedia }))
vi.mock('../../../app/server-gateway', () => ({ fetchConfig, fetchServer }))

const picture: PreparedFile = {
  kind: 'image',
  blob: new Blob(['x'], { type: 'image/webp' }),
  name: 'moon.webp',
  previewUrl: 'blob:moon',
  width: 4,
  height: 3,
}

const outbox = () => useOutbox.getState().items
const received = async () => (await gateway().messages.list('bob')).items

describe('outbox', () => {
  let app: ReturnType<typeof createLocalApp>

  beforeEach(async () => {
    vi.clearAllMocks()
    app = createLocalApp()
    app.attachments.set('drive://moon', 'image')
    fetchConfig.mockReset().mockResolvedValue({ viewOnce: true })
    uploadMedia.mockReset().mockResolvedValue('drive://moon')
    await app.register('bob')
    await app.signIn('ann')
    await app.befriend('ann', 'bob')
  })

  it('uploads for this purpose, then sends', async () => {
    await sendMessage('bob', '看', picture)
    expect(authorize).toHaveBeenCalled()
    await vi.waitFor(() => expect(outbox()).toEqual([]))
    expect(uploadMedia.mock.lastCall).toEqual([
      picture.blob,
      'moon.webp',
      expect.objectContaining({ kind: 'message', properties: { dreamerMessage: expect.any(String) } }),
    ])
    expect(await received()).toMatchObject([
      { text: '看', attachment: { kind: 'image', url: 'drive://moon', width: 4, height: 3 } },
    ])
    expect(useMessages.getState().threads.bob.items).toHaveLength(1)
  })

  it('keeps the order of texts and lets them pass an upload', async () => {
    let finish = (_url: string) => {}
    uploadMedia.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    await sendMessage('bob', '圖', picture)
    await sendMessage('bob', '一', null)
    await sendMessage('bob', '二', null)
    await vi.waitFor(() => expect(outbox()).toHaveLength(1))
    finish('drive://moon')
    await vi.waitFor(() => expect(outbox()).toEqual([]))
    expect((await received()).map(({ text }) => text)).toEqual(['圖', '二', '一'])
  })

  it('retries without uploading twice or sending twice', async () => {
    const send = gateway().messages.send
    const lost = vi.fn(async (input: Parameters<typeof send>[0]) => {
      await send(input)
      throw new NoticeError('無法連線')
    })
    const { messages } = gateway()
    const failing = { ...gateway(), messages: new Proxy(messages, { get: (target, name) => (name === 'send' ? lost : target[name as keyof typeof target]) }) }
    const { useSession } = await import('../../../stores/session')
    const working = gateway()
    useSession.setState({ gateway: failing })
    await sendMessage('bob', '', picture)
    await vi.waitFor(() => expect(outbox()).toMatchObject([{ phase: 'failed', error: '無法連線' }]))
    useSession.setState({ gateway: working })
    await retryMessage(outbox()[0])
    await vi.waitFor(() => expect(outbox()).toEqual([]))
    expect(uploadMedia).toHaveBeenCalledTimes(1)
    expect(await received()).toHaveLength(1)
  })

  it('keeps the choice through a retry and the photo out of the cache', async () => {
    const release = vi.spyOn(URL, 'revokeObjectURL')
    app.attachments.clear()
    await sendMessage('bob', '', { ...picture, once: true })
    await vi.waitFor(() => expect(outbox()).toMatchObject([{ phase: 'failed' }]))
    app.attachments.set('drive://moon', 'image')
    await retryMessage(outbox()[0])
    await vi.waitFor(() => expect(outbox()).toEqual([]))
    expect(uploadMedia).toHaveBeenCalledTimes(1)
    expect(await received()).toMatchObject([{ attachment: { url: '', once: 'waiting' } }])
    expect(release).toHaveBeenCalledWith('blob:moon')
    fetchServer.mockRejectedValue(new Error('refused'))
    await expect(loadMedia('drive://moon')).rejects.toThrow('refused')
    await expect(loadMedia('drive://moon?size=thumb')).rejects.toThrow('refused')
  })

  it('never sends the photo to a server that would show it like any other', async () => {
    fetchConfig.mockResolvedValue({})
    await sendMessage('bob', '', { ...picture, once: true })
    await vi.waitFor(() =>
      expect(outbox()).toMatchObject([{ phase: 'failed', error: '現在還不能傳只能看一次的照片，請稍後再試' }]),
    )
    expect(await received()).toEqual([])
    fetchConfig.mockResolvedValue({ viewOnce: true })
    await retryMessage(outbox()[0])
    await vi.waitFor(() => expect(outbox()).toEqual([]))
    expect(await received()).toMatchObject([{ attachment: { once: 'waiting' } }])
  })

  it('cancels an upload and removes the file that still arrived', async () => {
    let finish = (_url: string) => {}
    uploadMedia.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    await sendMessage('bob', '', picture)
    cancelUpload(outbox()[0].clientId)
    expect(outbox()).toEqual([])
    expect(uploadMedia.mock.lastCall![2].signal.aborted).toBe(true)
    finish('drive://moon')
    await vi.waitFor(() => expect(deleteMedia).toHaveBeenCalledWith('drive://moon'))
    expect(await received()).toEqual([])
  })

  it('removes the file of a message that is given up', async () => {
    app.attachments.clear()
    await sendMessage('bob', '', picture)
    await vi.waitFor(() => expect(outbox()).toMatchObject([{ phase: 'failed' }]))
    await discardMessage(outbox()[0])
    expect(outbox()).toEqual([])
    expect(deleteMedia).toHaveBeenCalledWith('drive://moon')
  })

  it('offers what an anonymous chat no longer took in the conversation', async () => {
    await sendMessage('match:c1', '剛好', null)
    await vi.waitFor(() => expect(outbox()).toMatchObject([{ phase: 'failed' }]))
    moveFailed('match:c1', 'bob')
    expect(outbox()).toMatchObject([{ handle: 'bob', phase: 'failed', error: '還沒送出，請再試一次' }])
    await retryMessage(outbox()[0])
    await vi.waitFor(() => expect(outbox()).toEqual([]))
    expect(await received()).toMatchObject([{ text: '剛好' }])
  })

  it('sends nothing without access to Drive', async () => {
    authorize.mockRejectedValueOnce(new NoticeError('尚未完成 Google 授權'))
    await expect(sendMessage('bob', '', picture)).rejects.toThrow('尚未完成')
    expect(outbox()).toEqual([])
  })
})
