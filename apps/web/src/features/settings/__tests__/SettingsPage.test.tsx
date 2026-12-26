import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NoticeError } from '../../../shared/errors'
import { useAiGuide } from '../../../stores/ai-guide'
import { saveAiKey, useAiKey } from '../../../stores/ai-key'
import { changeDraft, draftKey, useDrafts } from '../../../stores/drafts'
import { gateway, useSession } from '../../../stores/session'
import { createLocalApp, renderAt } from '../../../test/local-app'
import SettingsPage from '../SettingsPage'

const { endAllSessions } = vi.hoisted(() => ({ endAllSessions: vi.fn() }))
vi.mock('../../../app/server-gateway', () => ({ checkServer: vi.fn(), endAllSessions, endServerSession: async () => {} }))
vi.mock('../../../app/google-access', () => ({
  authorize: async () => {},
  forgetToken: async () => {},
  prepareGoogle: async () => {},
  requireToken: () => 'token',
  vertexScope: 'vertex',
}))

describe('settings', () => {
  let app: ReturnType<typeof createLocalApp>

  beforeEach(async () => {
    app = createLocalApp()
    await app.signIn('ann')
  })

  it('offers the guide with the own account and removes a key', async () => {
    renderAt('/', <SettingsPage />)
    expect(screen.queryByRole('button', { name: '怎麼取得金鑰' })).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: '我的 Google 帳號' }))
    await userEvent.click(await screen.findByRole('button', { name: '怎麼取得金鑰' }))
    expect(useAiGuide.getState()).toMatchObject({ isOpen: true, path: 'key' })
    expect(useSession.getState().user?.ai_mode).toBe('custom')

    await act(() => saveAiKey('a-key'))
    expect(screen.getByText(/只存在這台裝置/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '移除' }))
    expect(await screen.findByRole('button', { name: '開始設定' })).toBeInTheDocument()
    expect(useAiKey.getState().key).toBeNull()
  })

  it('keeps the chosen default for new dreams', async () => {
    renderAt('/', <SettingsPage />)
    await userEvent.click(screen.getByRole('radio', { name: '私人' }))
    await waitFor(async () => expect((await gateway().users.profile())?.default_visibility).toBe('private'))
    expect(screen.getByRole('radio', { name: '私人' })).toBeChecked()
  })

  it('unblocks a person from the list', async () => {
    await app.register('bob')
    await gateway().social.block('bob')
    renderAt('/', <SettingsPage />)
    const list = await screen.findByRole('list', { name: '封鎖名單' })
    await userEvent.click(within(list).getByRole('button', { name: '解除封鎖 bob' }))
    expect(await within(list).findByRole('button', { name: '關注 bob' })).toBeInTheDocument()
    await waitFor(async () => expect((await gateway().social.blocked()).items).toEqual([]))
  })

  it('signs out on every device, and stays signed in when the server cannot', async () => {
    renderAt('/', <SettingsPage />)
    const button = screen.getByRole('button', { name: '登出所有裝置' })
    endAllSessions.mockRejectedValueOnce(new NoticeError('無法連線'))
    await userEvent.click(button)
    expect(await screen.findByText('無法連線')).toBeInTheDocument()
    expect(useSession.getState().user).not.toBeNull()
    await userEvent.click(button)
    await waitFor(() => expect(useSession.getState().user).toBeNull())
    expect(endAllSessions).toHaveBeenCalledTimes(2)
  })

  it('deletes the account only after its handle is typed, and forgets its drafts', async () => {
    const { id } = useSession.getState().user!
    changeDraft(draftKey(id, '2026-12-01'), () => ({ description: '寫到一半' }))
    renderAt('/', <SettingsPage />)
    await userEvent.click(screen.getByRole('button', { name: '刪除帳號' }))
    const dialog = screen.getByRole('alertdialog', { name: '刪除帳號' })
    const confirm = within(dialog).getByRole('button', { name: '永久刪除' })
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByRole('textbox'), 'ann')
    await userEvent.click(confirm)
    await waitFor(() => expect(useSession.getState().user).toBeNull())
    expect(useDrafts.getState().drafts).toEqual({})
    expect(await app.store.users.get(id)).toBeNull()
  })
})
