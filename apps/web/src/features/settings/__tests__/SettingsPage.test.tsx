import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { changeDraft, draftKey, useDrafts } from '../../../stores/drafts'
import { gateway, useSession } from '../../../stores/session'
import { createLocalApp, renderAt } from '../../../test/local-app'
import SettingsPage from '../SettingsPage'

vi.mock('../../../app/server-gateway', () => ({ checkServer: vi.fn(), endServerSession: async () => {} }))
vi.mock('../../../app/google-access', () => ({ prepareGoogle: async () => {} }))

describe('settings', () => {
  let app: ReturnType<typeof createLocalApp>

  beforeEach(async () => {
    app = createLocalApp()
    await app.signIn('ann')
  })

  it('saves a custom project only when it is valid and stays signed in', async () => {
    renderAt('/', <SettingsPage />)
    await userEvent.click(screen.getByRole('radio', { name: /我的 GCP 專案/ }))
    const saveButton = screen.getByRole('button', { name: '儲存' })
    expect(saveButton).toBeDisabled()
    await userEvent.type(screen.getByRole('textbox', { name: 'GCP 專案 ID' }), 'my-project-123')
    await userEvent.click(saveButton)
    expect(await screen.findByText('已儲存')).toBeInTheDocument()
    expect(useSession.getState().user).toMatchObject({
      ai_mode: 'custom',
      custom_gcp_project_id: 'my-project-123',
    })
  })

  it('keeps the chosen default for new dreams', async () => {
    renderAt('/', <SettingsPage />)
    await userEvent.click(screen.getByRole('radio', { name: '私人' }))
    await waitFor(async () => expect((await gateway().users.profile())?.default_visibility).toBe('private'))
    expect(screen.getByRole('radio', { name: '私人' })).toBeChecked()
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
