import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeDrive } from '../../../../../packages/storage/test/fake-drive'
import { useConnection } from '../../stores/connection'
import { changeDraft, draftKey, useDrafts } from '../../stores/drafts'
import { gateway, useSession } from '../../stores/session'
import { connectDrive, getDriveToken, readDriveMedia, reconnectDrive, restoreDriveSession } from '../drive-session'
import { changeConnection, signOut } from '../sign-out'

describe('Google Drive session', () => {
  let count = 0
  let revoked: Set<string>
  let granting = true
  let prompts: (string | undefined)[]

  const click = (isActive: boolean) => vi.stubGlobal('navigator', { onLine: true, language: 'zh-TW', userActivation: { isActive } })

  beforeEach(() => {
    revoked = new Set()
    granting = true
    prompts = []
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'client')
    click(true)
    const drive = createFakeDrive((token) => (revoked.has(token) ? null : token.split('-')[0]))
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url.includes('/files/video?fields')) return Response.json({ mimeType: 'video/mp4' })
      if (!url.includes('/files/picture?alt=media')) return drive.fetcher(url, init)
      const token = new Headers(init?.headers).get('Authorization')!.replace('Bearer ', '')
      return new Response(token, { status: revoked.has(token) ? 401 : 200 })
    })
    window.google = {
      accounts: {
        id: { initialize() {}, renderButton() {}, disableAutoSelect() {} },
        oauth2: {
          initTokenClient: ({ callback }) => ({
            requestAccessToken: (options) => {
              prompts.push(options?.prompt)
              callback(granting ? { access_token: `ann-${++count}`, expires_in: 3600 } : {})
            },
          }),
          hasGrantedAllScopes: () => true,
        },
      },
    }
    useConnection.getState().connectDrive()
    useSession.setState({ status: 'signed-out', user: null })
  })

  afterEach(async () => {
    await signOut()
    delete window.google
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    useDrafts.setState({ drafts: {} })
    useConnection.setState({ mode: 'server', serverUrl: '' })
  })

  it('opens the session after one consent', async () => {
    await connectDrive({ acceptedTerms: true })
    expect(useSession.getState()).toMatchObject({ status: 'signed-in', user: { id: 'google-ann' } })
    expect(await gateway().dreams.listAll()).toEqual([])
    expect(prompts).toEqual([''])
  })

  it('renews a rejected token silently and once', async () => {
    await connectDrive({ acceptedTerms: true })
    const token = await getDriveToken()
    const renewed = await Promise.all([getDriveToken(token), getDriveToken(token)])
    expect(renewed[0]).not.toBe(token)
    expect(renewed[1]).toBe(renewed[0])
    expect(prompts).toEqual(['', 'none'])
  })

  it('asks to reconnect when no window may open', async () => {
    await connectDrive({ acceptedTerms: true })
    click(false)
    await expect(getDriveToken(await getDriveToken())).rejects.toThrow('需要你的 Google 授權')
    expect(useConnection.getState().driveProblem).toBe('access')
    await reconnectDrive()
    expect(useConnection.getState().driveProblem).toBeNull()
  })

  it('stays signed in when the renewal is refused', async () => {
    await connectDrive({ acceptedTerms: true })
    granting = false
    await expect(getDriveToken(await getDriveToken())).rejects.toThrow('需要你的 Google 授權')
    expect(useSession.getState().status).toBe('signed-in')
  })

  it('reads pictures with the token of the person', async () => {
    await connectDrive({ acceptedTerms: true })
    const token = await getDriveToken()
    expect(await (await readDriveMedia('drive://picture')).text()).toBe(token)
    revoked.add(token)
    expect(await (await readDriveMedia('drive://picture')).text()).not.toBe(token)
    await expect(readDriveMedia('drive://video?size=thumb')).rejects.toThrow('沒有預覽圖')
    await expect(readDriveMedia('drive://gone')).rejects.toThrow('找不到這個檔案')
  })

  it('waits for a click after a reload', async () => {
    useSession.setState({ status: 'restoring' })
    await restoreDriveSession()
    expect(useSession.getState().status).toBe('signed-out')
    expect(prompts).toEqual([])
  })

  it('signs out before the connection changes and keeps the drafts of that mode', async () => {
    await connectDrive({ acceptedTerms: true })
    const key = draftKey('google-ann', '2026-12-01')
    changeDraft(key, () => ({ description: '寫到一半' }))
    await changeConnection()
    expect(useSession.getState().user).toBeNull()
    expect(useConnection.getState().mode).toBeNull()
    expect(useDrafts.getState().drafts[key].description).toBe('寫到一半')

    useConnection.getState().connectDrive()
    await connectDrive({ acceptedTerms: true })
    await signOut()
    expect(useDrafts.getState().drafts).toEqual({})
  })
})
