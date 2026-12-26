import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { save, type AuthoredDream } from '@dreamer/core'
import { gateway, useSession } from '../../../stores/session'
import { createLocalApp, renderAt } from '../../../test/local-app'
import { Comments } from '../Comments'

describe('comments', () => {
  let app: ReturnType<typeof createLocalApp>
  let dream: AuthoredDream

  const comment = (name: string, content: string, parent_id: string | null = null) =>
    app.as(name).comments.create({ target_type: 'dream', target_id: dream.id, content, parent_id })

  beforeEach(async () => {
    app = createLocalApp()
    await app.register('bob')
    await app.signIn('ann')
    dream = await app.as('ann').dreams.get((await app.dream('bob')).id)
  })

  it('picks a mention with Enter only after composing ends', async () => {
    renderAt('/', <Comments dream={dream} />)
    const input = screen.getByRole('textbox', { name: '留言' })
    await screen.findByText('還沒有留言')
    await userEvent.type(input, '@bo')
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 })
    expect(input).toHaveValue('@bo')
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(input).toHaveValue('@bob ')
    expect(input).toHaveProperty('selectionStart', 5)
    await userEvent.type(input, '好美')
    await userEvent.click(screen.getByRole('button', { name: '送出' }))
    await screen.findByText(/好美/)
    expect(await app.as('ann').comments.list(dream.id)).toMatchObject([{ mentions: [{ handle: 'bob' }] }])
  })

  it('puts a reply under its comment', async () => {
    const root = await comment('bob', '第一則')
    renderAt('/', <Comments dream={dream} />)
    await userEvent.click(await screen.findByRole('button', { name: '回覆' }))
    const item = screen.getByRole('listitem')
    await userEvent.type(within(item).getByRole('textbox', { name: '回覆' }), '謝謝')
    await userEvent.click(within(item).getByRole('button', { name: '送出' }))
    expect(await within(item).findByRole('listitem')).toHaveTextContent('謝謝')
    expect((await app.as('ann').comments.list(dream.id))[1].parent_id).toBe(root.id)
  })

  it('lets a visitor delete only what they wrote', async () => {
    await comment('bob', '別人的')
    await comment('ann', '我的')
    renderAt('/', <Comments dream={dream} />)
    await screen.findByText('我的')
    const [others, mine] = screen.getAllByRole('listitem')
    expect(within(others).queryByRole('button', { name: '刪除' })).not.toBeInTheDocument()
    await userEvent.click(within(mine).getByRole('button', { name: '刪除' }))
    const dialog = screen.getByRole('alertdialog', { name: '刪除留言' })
    await userEvent.click(within(dialog).getByRole('button', { name: '刪除' }))
    await waitFor(() => expect(screen.queryByText('我的')).not.toBeInTheDocument())
  })

  it('reports the comment, not its author', async () => {
    await comment('bob', '別人的')
    renderAt('/', <Comments dream={dream} />)
    await userEvent.click(await screen.findByRole('button', { name: 'bob 的更多選項' }))
    await userEvent.click(screen.getByRole('button', { name: '檢舉留言' }))
    const dialog = screen.getByRole('dialog', { name: '檢舉 bob 的留言' })
    await userEvent.click(within(dialog).getByRole('radio', { name: '騷擾或霸凌' }))
    await userEvent.click(within(dialog).getByRole('button', { name: '送出檢舉' }))
    expect(await within(dialog).findByText('謝謝你的檢舉，管理員會查看。')).toBeInTheDocument()
    const { user } = useSession.getState()
    await app.store.commit([save('users', { ...user!, role: 'admin' })])
    const { items } = await gateway().social.reports()
    expect(items).toMatchObject([{ type: 'comment', comment: { text: '別人的', dreamId: dream.id } }])
  })

  it('hides the comments of a person once blocked', async () => {
    dream = await app.as('ann').dreams.get((await app.dream('ann')).id)
    await comment('bob', '別人的')
    await comment('ann', '我的')
    renderAt('/', <Comments dream={dream} />)
    await userEvent.click(await screen.findByRole('button', { name: 'bob 的更多選項' }))
    expect(screen.queryByRole('button', { name: 'ann 的更多選項' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '封鎖' }))
    await userEvent.click(screen.getByRole('button', { name: '封鎖' }))
    await waitFor(() => expect(screen.queryByText('別人的')).not.toBeInTheDocument())
    expect(screen.getByText('我的')).toBeInTheDocument()
  })

  it('keeps the place of a comment whose author has left', async () => {
    const root = await comment('ann', '再見')
    await comment('bob', '保重', root.id)
    await app.as('ann').users.deleteAccount('ann')
    app.signOut()
    renderAt('/', <Comments dream={dream} />)
    expect(await screen.findByText('這則留言已刪除')).toBeInTheDocument()
    expect(screen.getByText('保重')).toBeInTheDocument()
  })

  it('keeps an unsent comment when its page closes', async () => {
    const { unmount } = renderAt('/', <Comments dream={dream} />)
    await userEvent.type(screen.getByRole('textbox', { name: '留言' }), '寫到一半')
    unmount()
    renderAt('/', <Comments dream={dream} />)
    expect(screen.getByRole('textbox', { name: '留言' })).toHaveValue('寫到一半')
  })

  it('invites anonymous readers to sign in', async () => {
    app.signOut()
    renderAt('/dream/1', <Comments dream={dream} />)
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: '登入後留言' }))
    expect(sessionStorage.getItem('dreamer_return_to')).toBe('/dream/1')
  })
})
