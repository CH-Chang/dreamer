import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { gateway } from '../../../stores/session'
import { createLocalApp, renderAt } from '../../../test/local-app'
import EditProfilePage from '../EditProfilePage'
import MePage from '../MePage'

vi.mock('../../../app/google-access', () => ({ prepareGoogle: async () => {}, driveScope: 'drive' }))
vi.mock('../../../app/server-gateway', () => ({ endServerSession: async () => {} }))

describe('my page', () => {
  let app: ReturnType<typeof createLocalApp>

  beforeEach(async () => {
    app = createLocalApp()
    await app.register('bob')
    await app.signIn('ann')
  })

  it('filters my dreams by who sees them', async () => {
    await app.dream('ann', { title: '給大家' })
    await app.dream('ann', { title: '給自己', visibility: 'private' })
    renderAt('/me', <MePage />)
    const list = screen.getByRole('list', { name: '我的夢境' })
    await waitFor(() => expect(within(list).getAllByRole('link')).toHaveLength(2))
    await userEvent.click(screen.getByRole('button', { name: '私人' }))
    expect(within(list).getByRole('link', { name: /給自己/ })).toBeInTheDocument()
    expect(within(list).queryByRole('link', { name: /給大家/ })).not.toBeInTheDocument()
  })

  it('shows my counts, quota and menu', async () => {
    await app.dream('ann')
    await app.dream('ann', { visibility: 'private' })
    renderAt('/me', <MePage />)
    await waitFor(() => expect(screen.getByText('夢').parentElement).toHaveTextContent('夢2'))
    const quota = screen.getByRole('region', { name: '我的額度' })
    await waitFor(() => expect(within(quota).getAllByText(/^剩 \d+$/)).toHaveLength(4))
    const menu = screen.getByRole('navigation', { name: '更多' })
    expect(within(menu).getByRole('link', { name: '設定' })).toBeInTheDocument()
    expect(within(menu).getByRole('link', { name: '好友' })).toHaveAttribute('href', '/me/friends')
    expect(await screen.findByRole('link', { name: '關注者 0' })).toHaveAttribute('href', '/@ann/followers')
    expect(within(menu).getByRole('button', { name: '登出' })).toBeInTheDocument()
    expect(within(menu).queryByRole('link', { name: '管理' })).not.toBeInTheDocument()
  })

  it('refuses a handle that is taken and saves a free one', async () => {
    renderAt('/me/edit', <EditProfilePage />)
    const handle = screen.getByRole('textbox', { name: '公開 ID' })
    await userEvent.clear(handle)
    await userEvent.type(handle, 'bob')
    expect(await screen.findByText('這個 ID 已有人使用')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '儲存' })).toBeDisabled()
    await userEvent.type(handle, '_2')
    await userEvent.type(screen.getByRole('textbox', { name: '自我介紹' }), '愛作夢')
    await screen.findByText('這個 ID 可以使用')
    await userEvent.click(screen.getByRole('button', { name: '儲存' }))
    await waitFor(async () => expect(await gateway().users.profile()).toMatchObject({ handle: 'bob_2', bio: '愛作夢' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
})
