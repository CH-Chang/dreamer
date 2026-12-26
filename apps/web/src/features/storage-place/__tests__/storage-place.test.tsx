import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeDrive } from '../../../../../../packages/storage/test/fake-drive'
import { findUploadFolder } from '../../../app/drive-folder'
import { useStoragePlace } from '../../../stores/storage-place'
import { createLocalApp, renderAt } from '../../../test/local-app'
import { StoragePlace } from '../StoragePlace'
import StoragePlaceStep from '../StoragePlaceStep'

vi.mock('../../../app/google-access', () => ({
  authorize: async () => useStoragePlace.setState({ isGranted: true }),
  driveScope: 'drive',
  forgetToken: async () => {},
  prepareGoogle: async () => {},
  requireToken: () => 'ann',
}))

describe('storage place', () => {
  let drive: ReturnType<typeof createFakeDrive>
  const mark = (chosen: string) => ({ dreamer: 'media', chosen })

  beforeEach(async () => {
    await createLocalApp().signIn('ann')
    drive = createFakeDrive()
    vi.stubGlobal('fetch', drive.fetcher)
    useStoragePlace.setState({ isGranted: true, replacedBy: null })
  })

  afterEach(() => vi.unstubAllGlobals())

  it('asks an account without a folder and keeps the answer', async () => {
    renderAt('/', <StoragePlaceStep />)
    const step = await screen.findByRole('dialog', { name: '作品存在哪裡' })
    const name = within(step).getByRole('textbox', { name: '資料夾名稱' })
    expect(name).toHaveValue('夢貘')
    await userEvent.clear(name)
    await userEvent.type(name, '夢的作品')
    await userEvent.click(within(step).getByRole('radio', { name: '分開放' }))
    await userEvent.click(within(step).getByRole('button', { name: '儲存' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(drive.files).toMatchObject([{ name: '夢的作品', appProperties: { layout: 'split' } }])
  })

  it('still asks after an upload made the folder, and renames that one', async () => {
    const id = await findUploadFolder()
    renderAt('/', <StoragePlaceStep />)
    const name = await screen.findByRole('textbox', { name: '資料夾名稱' })
    await userEvent.clear(name)
    await userEvent.type(name, '夢的作品')
    await userEvent.click(screen.getByRole('button', { name: '儲存' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(drive.files).toMatchObject([{ id, name: '夢的作品' }])
  })

  it('takes the defaults when skipped', async () => {
    renderAt('/', <StoragePlaceStep />)
    await userEvent.click(await screen.findByRole('button', { name: '使用預設' }))
    await waitFor(() => expect(drive.files).toMatchObject([{ name: '夢貘', appProperties: { layout: 'together' } }]))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('does not ask again, and tells about a replaced folder', async () => {
    drive.add('ann', { name: '我的夢', appProperties: mark('2026-01-01') })
    renderAt('/', <><StoragePlaceStep /><StoragePlace /></>)
    await screen.findByText('我的夢')
    expect(screen.queryByRole('dialog')).toBeNull()
    act(() => useStoragePlace.setState({ replacedBy: '我的夢' }))
    expect(screen.getByText(/已建立新的「我的夢」/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '關閉通知' }))
    expect(screen.queryByText(/已建立新的/)).toBeNull()
  })

  it('shows, renames and changes the folder in settings after connecting', async () => {
    useStoragePlace.setState({ isGranted: false })
    drive.add('ann', { name: '舊的', appProperties: mark('2026-01-01') })
    const { id } = drive.add('ann', { name: '現在的', appProperties: mark('2026-02-01') })
    renderAt('/', <StoragePlace />)
    await userEvent.click(screen.getByRole('button', { name: /^儲存位置/ }))
    const place = within(screen.getByRole('dialog', { name: '儲存位置' }))
    await userEvent.click(screen.getByRole('button', { name: '連接 Google Drive' }))
    expect(await screen.findByRole('link', { name: '在雲端硬碟開啟' })).toHaveAttribute('href', expect.stringContaining(id))

    await userEvent.click(screen.getByRole('button', { name: '重新命名' }))
    const name = screen.getByRole('textbox', { name: '資料夾名稱' })
    await userEvent.clear(name)
    await userEvent.type(name, '改過的')
    await userEvent.click(screen.getByRole('button', { name: '儲存' }))
    expect(await place.findByText('改過的')).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1))

    await userEvent.click(screen.getByRole('button', { name: '更換資料夾' }))
    await userEvent.click(screen.getByRole('button', { name: '舊的' }))
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1))
    expect(place.getByText('舊的')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '更換資料夾' }))
    await userEvent.type(screen.getByRole('textbox', { name: '新資料夾的名稱' }), '新的')
    await userEvent.click(screen.getByRole('button', { name: '建立並使用' }))
    expect(await place.findByText('新的')).toBeInTheDocument()
    expect(drive.files).toHaveLength(3)
  })
})
