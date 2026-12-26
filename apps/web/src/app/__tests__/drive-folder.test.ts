import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeDrive } from '../../../../../packages/storage/test/fake-drive'
import { useSession } from '../../stores/session'
import { useStoragePlace } from '../../stores/storage-place'
import { createLocalApp } from '../../test/local-app'
import {
  changeFolder,
  findUploadFolder,
  listMediaFolders,
  saveFirstChoice,
  startNewFolder,
  switchFolder,
} from '../drive-folder'

vi.mock('../google-access', () => ({ driveScope: 'drive', requireToken: () => 'ann', forgetToken: async () => {} }))

describe('media folder', () => {
  let drive: ReturnType<typeof createFakeDrive>
  const live = () => drive.files.filter(({ trashed }) => !trashed)
  const fileOf = (id: string) => drive.files.find((file) => file.id === id)!

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    await createLocalApp().signIn('ann')
    drive = createFakeDrive()
    vi.stubGlobal('fetch', drive.fetcher)
    useStoragePlace.setState({ replacedBy: null })
  })

  afterEach(() => {
    useSession.getState().close()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('creates one folder for uploads at the same time and finds it after a rename and a move', async () => {
    const [id, other] = await Promise.all([findUploadFolder('comic'), findUploadFolder()])
    expect(other).toBe(id)
    expect(live()).toMatchObject([{ name: '夢貘' }])
    Object.assign(fileOf(id), { name: '2026 的夢', parents: ['elsewhere'] })
    expect(await findUploadFolder('video')).toBe(id)
    expect(live()).toHaveLength(1)
  })

  it('adopts the folder from before the mark', async () => {
    const { id } = drive.add('ann', { name: '夢貘' })
    expect(await listMediaFolders()).toEqual([])
    expect(await findUploadFolder()).toBe(id)
    expect(await listMediaFolders()).toMatchObject([{ id, name: '夢貘' }])
  })

  it('gives the folder of an upload under way the first choice', async () => {
    const id = await findUploadFolder('comic')
    expect((await listMediaFolders())[0].chosenAt).toBe('')
    await saveFirstChoice({ name: '夢的作品', layout: 'split' })
    expect(await listMediaFolders()).toMatchObject([{ id, name: '夢的作品', layout: 'split' }])
    expect((await listMediaFolders())[0].chosenAt).not.toBe('')
    expect(live()).toHaveLength(1)
  })

  it('keeps comics and videos in subfolders, and everything else beside them', async () => {
    await saveFirstChoice({ name: '夢貘', layout: 'split' })
    const home = await findUploadFolder()
    const comics = await findUploadFolder('comic')
    expect(fileOf(comics)).toMatchObject({ name: '漫畫', parents: [home] })
    expect(await findUploadFolder('comic')).toBe(comics)
    expect(fileOf(await findUploadFolder('video')).name).toBe('影片')
    await changeFolder(home, { layout: 'together' })
    expect(await findUploadFolder('comic')).toBe(home)
  })

  it('keeps the files of messages in a subfolder of their own with every layout', async () => {
    await saveFirstChoice({ name: '夢貘', layout: 'together' })
    const home = await findUploadFolder()
    const messages = await findUploadFolder('message')
    expect(fileOf(messages)).toMatchObject({ name: '私訊', parents: [home] })
    expect(await findUploadFolder('message')).toBe(messages)
  })

  it('uses the newest choice', async () => {
    const first = await findUploadFolder()
    vi.advanceTimersByTime(1000)
    const { id: second } = await startNewFolder({ name: '新的', layout: 'together' })
    expect(await findUploadFolder()).toBe(second)
    vi.advanceTimersByTime(1000)
    await switchFolder(first)
    expect(await findUploadFolder()).toBe(first)
  })

  it.each([
    ['in the bin', (id: string) => Object.assign(fileOf(id), { trashed: true })],
    ['gone', (id: string) => drive.files.splice(drive.files.indexOf(fileOf(id)), 1)],
  ])('replaces a folder that is %s and says so', async (_, lose) => {
    await saveFirstChoice({ name: '我的夢', layout: 'split' })
    const lost = await findUploadFolder()
    lose(lost)
    vi.advanceTimersByTime(1000)
    const id = await findUploadFolder()
    expect(id).not.toBe(lost)
    expect(useStoragePlace.getState().replacedBy).toBe('我的夢')
    expect((await listMediaFolders())[0]).toMatchObject({ id, name: '我的夢', layout: 'split' })
  })
})
