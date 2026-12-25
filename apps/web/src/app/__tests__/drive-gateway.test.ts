import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeDrive } from '../../../../../packages/storage/test/fake-drive'
import { useConnection } from '../../stores/connection'
import { DiaryTrashedError, openDrive, type OpenDriveOptions } from '../drive-gateway'

describe('Google Drive gateway', () => {
  let drive: ReturnType<typeof createFakeDrive>
  let token = 'ann'

  const open = (options?: OpenDriveOptions) => openDrive(async () => token, { acceptedTerms: true, ...options })

  beforeEach(() => {
    token = 'ann'
    drive = createFakeDrive((name) => (name === 'revoked' ? null : name.split('-')[0]))
    vi.stubGlobal('fetch', drive.fetcher)
    useConnection.setState({ mode: 'drive', driveProblem: null })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    useConnection.setState({ mode: 'server', driveProblem: null })
  })

  it('keeps private dreams in one spreadsheet for the same person', async () => {
    const first = await open()
    expect(first.user).toMatchObject({ id: 'google-ann', default_visibility: 'private', ai_mode: 'custom' })
    await first.gateway.dreams.create({ date: '2026-12-01', description: '海' })

    const second = await open()
    expect(second.user).toEqual(first.user)
    expect(await second.gateway.dreams.listAll()).toMatchObject([{ description: '海', visibility: 'private' }])
    expect(drive.files).toHaveLength(1)
  })

  it('asks for consent before it creates a diary, and never again', async () => {
    await expect(open({ acceptedTerms: false })).rejects.toMatchObject({ reason: 'needs_terms' })
    expect(drive.files).toHaveLength(0)
    const { user } = await open()
    expect(user.consented_at).not.toBe('')
    expect((await open({ acceptedTerms: false })).user).toEqual(user)
  })

  it('asks before it replaces a diary in the trash, and keeps the person', async () => {
    await open()
    drive.files[0].trashed = true
    await expect(open()).rejects.toBeInstanceOf(DiaryTrashedError)
    expect((await open({ replaceTrashed: true })).user.id).toBe('google-ann')
    expect(drive.files).toHaveLength(2)
  })

  it('explains a deleted spreadsheet', async () => {
    const { gateway } = await open()
    drive.files.length = 0
    await expect(gateway.dreams.create({ date: '2026-12-01', description: '海' })).rejects.toThrow('可能已被刪除')
    expect(useConnection.getState().driveProblem).toBe('missing')
  })

  it('explains revoked access and a lost connection', async () => {
    const { gateway } = await open()
    const write = () => gateway.dreams.create({ date: '2026-12-01', description: '海' })
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    await expect(write()).rejects.toThrow('請檢查網路')
    expect(useConnection.getState().driveProblem).toBeNull()

    vi.stubGlobal('fetch', drive.fetcher)
    token = 'revoked'
    await expect(write()).rejects.toThrow('需要你的 Google 授權')
    expect(useConnection.getState().driveProblem).toBe('access')
  })

  it('accepts a renewed token but not the one of another account', async () => {
    const { gateway } = await open()
    token = 'ann-renewed'
    await gateway.dreams.create({ date: '2026-12-01', description: '海' })
    token = 'bob'
    await expect(gateway.dreams.create({ date: '2026-12-01', description: '山' })).rejects.toThrow('請改用 ann@e2e.test')
    expect(drive.files).toHaveLength(1)
  })
})
