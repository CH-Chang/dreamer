import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DomainError } from '@dreamer/core'
import { siteAddress } from '../../../shared/site-address'
import { createLocalApp, renderAt } from '../../../test/local-app'
import MessagesPage from '../MessagesPage'

const { authorize, deleteMedia, fetchConfig, fetchServer, shrinkImage } = vi.hoisted(() => ({
  shrinkImage: vi.fn(async () => ({ blob: new Blob(['x'], { type: 'image/webp' }), width: 4, height: 3 })),
  authorize: vi.fn(async () => {}),
  deleteMedia: vi.fn(async () => true),
  fetchConfig: vi.fn(async () => ({ viewOnce: true }) as { viewOnce?: boolean }),
  fetchServer: vi.fn(),
}))
vi.mock('../../../app/google-access', () => ({ authorize, driveScope: 'drive', findToken: () => 'token', prepareGoogle: async () => {} }))
vi.mock('../../../app/drive-files', () => ({ uploadMedia: vi.fn(), deleteMedia }))
vi.mock('../../../app/server-gateway', () => ({ fetchConfig, fetchServer }))
vi.mock('../../../shared/media/shrink-image', () => ({ shrinkImage }))

const open = (path: string) =>
  renderAt(
    path,
    <Routes>
      <Route path="/messages/:handle?" element={<MessagesPage />} />
    </Routes>,
  )

const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }))
const box = () => screen.findByRole('textbox', { name: '訊息' })
const thread = () => screen.getByRole('region', { name: '對話內容' })

describe('messages page', () => {
  let app: ReturnType<typeof createLocalApp>
  let count = 0

  const send = (from: string, to: string, text: string, url?: string) =>
    app.as(from).messages.send({
      handle: to,
      clientId: `client-${++count}`,
      text,
      attachment: url ? { kind: 'image', url, name: 'moon.webp', size: 1 } : null,
    })

  beforeEach(async () => {
    vi.clearAllMocks()
    fetchServer.mockRejectedValue(new DomainError('not-found', '找不到媒體', 'gone'))
    app = createLocalApp()
    await app.register('bob')
    await app.signIn('ann')
  })

  it('sends with Enter, but not while composing or with Shift', async () => {
    await app.befriend('ann', 'bob')
    open('/messages/bob')
    const input = await box()
    await userEvent.type(input, '晚安')
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 })
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true })
    expect(input).toHaveValue('晚安')
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(input).toHaveValue(''))
    expect(await within(thread()).findByText('晚安')).toBeInTheDocument()
    expect((await app.as('bob').messages.list('ann')).items).toMatchObject([{ text: '晚安', is_mine: false }])
  })

  it('lets a stranger write one text and then wait', async () => {
    open('/messages/bob')
    const input = await box()
    expect(screen.queryByLabelText('選擇檔案')).not.toBeInTheDocument()
    await userEvent.type(input, '你好')
    await press('傳送')
    expect(await screen.findByText('對方接受後才能繼續傳訊息。')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: '訊息' })).not.toBeInTheDocument()
  })

  it('accepts a request', async () => {
    await send('bob', 'ann', '認識一下')
    open('/messages/bob?box=requests')
    expect(await screen.findByRole('group', { name: '訊息請求' })).toBeInTheDocument()
    await press('接受')
    await waitFor(() => expect(screen.queryByRole('group', { name: '訊息請求' })).not.toBeInTheDocument())
    expect((await app.as('bob').messages.open('ann')).state).toBe('open')
  })

  it('declines a request without telling the sender', async () => {
    await send('bob', 'ann', '認識一下')
    const { router } = open('/messages/bob?box=requests')
    await press('拒絕')
    await waitFor(() => expect(router.state.location.pathname).toBe('/messages'))
    expect(await screen.findByText('沒有訊息請求')).toBeInTheDocument()
    expect((await app.as('bob').messages.open('ann')).state).toBe('requested')
  })

  it('shows what was read', async () => {
    await app.befriend('ann', 'bob')
    const { id } = await send('ann', 'bob', '看到了嗎')
    await app.as('bob').messages.read('ann', id)
    open('/messages/bob')
    expect(await screen.findByText('已讀')).toBeInTheDocument()
  })

  it('unsends a message together with its file', async () => {
    await app.befriend('ann', 'bob')
    app.attachments.set('drive://moon', 'image')
    await send('ann', 'bob', '月亮', 'drive://moon')
    open('/messages/bob')
    expect(await screen.findByText('檔案已遺失')).toBeInTheDocument()
    await press('訊息選項')
    await press('收回')
    await userEvent.click(within(screen.getByRole('dialog', { name: '收回訊息' })).getByRole('button', { name: '收回' }))
    await waitFor(() => expect(deleteMedia).toHaveBeenCalledWith('drive://moon'))
    expect(authorize).toHaveBeenCalled()
    expect(within(thread()).queryByText('月亮')).not.toBeInTheDocument()
  })

  it('unsends a photo seen once together with its file', async () => {
    await app.befriend('ann', 'bob')
    app.attachments.set('drive://moon', 'image')
    await app.as('ann').messages.send({
      handle: 'bob',
      clientId: 'once',
      text: '',
      attachment: { kind: 'image', url: 'drive://moon', name: 'moon.webp', size: 1, once: true },
    })
    open('/messages/bob')
    expect(await screen.findByText('對方還沒打開')).toBeInTheDocument()
    await press('訊息選項')
    await press('收回')
    await userEvent.click(within(screen.getByRole('dialog', { name: '收回訊息' })).getByRole('button', { name: '收回' }))
    await waitFor(() => expect(deleteMedia).toHaveBeenCalledWith('drive://moon'))
    await waitFor(async () => expect(await app.as('ann').messages.spentPhotos()).toEqual([]))
    expect(deleteMedia).toHaveBeenCalledTimes(1)
  })

  it('offers to send a picture that can be seen once', async () => {
    await app.befriend('ann', 'bob')
    open('/messages/bob')
    await box()
    await userEvent.upload(screen.getByLabelText('選擇檔案'), new File(['x'], 'moon.png', { type: 'image/png' }))
    const choice = await screen.findByRole('switch', { name: '只能看一次' })
    expect(choice).not.toBeChecked()
    expect(choice).toHaveAccessibleDescription(/瀏覽器擋不住螢幕截圖/)
    await userEvent.click(choice)
    expect(choice).toBeChecked()
    await press('移除檔案')
    await userEvent.upload(screen.getByLabelText('選擇檔案'), new File(['x'], 'sea.png', { type: 'image/png' }))
    expect(await screen.findByRole('switch', { name: '只能看一次' })).not.toBeChecked()
  })

  it('does not offer it on a server that cannot do it', async () => {
    fetchConfig.mockResolvedValueOnce({})
    await app.befriend('ann', 'bob')
    open('/messages/bob')
    await box()
    await userEvent.upload(screen.getByLabelText('選擇檔案'), new File(['x'], 'moon.png', { type: 'image/png' }))
    expect(await screen.findByRole('button', { name: '移除檔案' })).toBeInTheDocument()
    await waitFor(() => expect(fetchConfig).toHaveBeenCalled())
    expect(screen.queryByRole('switch', { name: '只能看一次' })).not.toBeInTheDocument()
  })

  it('deletes a conversation on this side only', async () => {
    await app.befriend('ann', 'bob')
    await send('ann', 'bob', '再見')
    const { router } = open('/messages/bob')
    await press('對話選項')
    await press('刪除對話')
    await press('刪除')
    await waitFor(() => expect(router.state.location.pathname).toBe('/messages'))
    expect((await app.as('ann').messages.list('bob')).items).toEqual([])
    expect((await app.as('bob').messages.list('ann')).items).toHaveLength(1)
  })

  it('shows a public dream as a card and a private one as a link', async () => {
    await app.befriend('ann', 'bob')
    const shown = await app.dream('bob', { title: '燈塔' })
    const hidden = await app.dream('bob', { title: '秘密', visibility: 'private' })
    await send('bob', 'ann', siteAddress(`/dream/${shown.id}`))
    await send('bob', 'ann', siteAddress(`/dream/${hidden.id}`))
    open('/messages/bob')
    expect(await screen.findByRole('link', { name: /燈塔/ })).toHaveAttribute('href', `/dream/${shown.id}`)
    expect(screen.getByRole('link', { name: siteAddress(`/dream/${hidden.id}`) })).toBeInTheDocument()
    expect(screen.queryByText('秘密')).not.toBeInTheDocument()
  })

  it('does not link to someone who left', async () => {
    await app.befriend('ann', 'bob')
    await send('bob', 'ann', '再見')
    await app.as('bob').users.deleteAccount('bob')
    open('/messages')
    await userEvent.click(await screen.findByRole('link', { name: /再見/ }))
    expect(await screen.findByText('無法再傳訊息給對方。')).toBeInTheDocument()
    expect(within(screen.getByRole('heading', { level: 2 })).queryByRole('link')).not.toBeInTheDocument()
    await press('對話選項')
    expect(screen.queryByRole('button', { name: '封鎖' })).not.toBeInTheDocument()
  })
})
