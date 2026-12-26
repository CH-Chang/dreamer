import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { gateway } from '../../../stores/session'
import { createLocalApp, renderAt } from '../../../test/local-app'
import PersonPage from '../../people/PersonPage'
import FriendsPage from '../FriendsPage'
import PeoplePage from '../PeoplePage'

const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }))

const openBob = () => renderAt('/@bob', <PersonPage handle="bob" />)

describe('people', () => {
  let app: ReturnType<typeof createLocalApp>

  beforeEach(async () => {
    sessionStorage.clear()
    app = createLocalApp()
    await app.register('bob')
    await app.signIn('ann')
  })

  const relationToBob = async () => (await gateway().users.author('bob'))?.relation

  it('follows, counts and unfollows only after asking', async () => {
    openBob()
    await press('關注 bob')
    const following = await screen.findByRole('button', { name: '已關注 bob' })
    expect(screen.getByRole('link', { name: '關注者 1' })).toHaveAttribute('href', '/@bob/followers')
    await waitFor(async () => expect(await relationToBob()).toMatchObject({ follows: true }))

    await userEvent.click(following)
    await userEvent.click(screen.getByRole('button', { name: '繼續關注' }))
    expect(following).toHaveAccessibleName('已關注 bob')
    await userEvent.click(following)
    await press('取消關注')
    expect(await screen.findByRole('button', { name: '關注 bob' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '關注者 0' })).toBeInTheDocument()
    await waitFor(async () => expect(await relationToBob()).toMatchObject({ follows: false }))
  })

  it('offers to follow back and then calls it friendship', async () => {
    await app.as('bob').social.follow('ann')
    openBob()
    await press('回關 bob')
    await waitFor(async () => expect(await relationToBob()).toMatchObject({ follows: true }))
    await press('好友 bob')
    expect(screen.getByRole('alertdialog', { name: '取消關注 bob？' })).toHaveTextContent('不再是好友')
  })

  it('takes a failed follow back and says so', async () => {
    openBob()
    const button = await screen.findByRole('button', { name: '關注 bob' })
    vi.spyOn(app.store, 'commit').mockRejectedValueOnce(new Error('down'))
    await userEvent.click(button)
    expect(await screen.findByRole('alert')).toHaveTextContent('發生錯誤，請稍後再試')
    expect(button).toHaveAccessibleName('關注 bob')
    expect(screen.getByRole('link', { name: '關注者 0' })).toBeInTheDocument()
  })

  it('asks visitors to sign in and remembers the page', async () => {
    app.signOut()
    openBob()
    await press('關注 bob')
    const dialog = screen.getByRole('dialog', { name: '登入後關注 bob' })
    await userEvent.click(within(dialog).getByRole('link', { name: '登入' }))
    expect(sessionStorage.getItem('dreamer_return_to')).toBe('/@bob')
    expect(screen.queryByRole('button', { name: 'bob 的更多選項' })).not.toBeInTheDocument()
  })

  it('offers nothing towards oneself', async () => {
    renderAt('/@ann', <PersonPage handle="ann" />)
    expect(await screen.findByRole('link', { name: '關注中 0' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /關注 ann|更多選項/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '傳訊息' })).not.toBeInTheDocument()
  })

  it('hides the dreams of a blocked person until unblocked', async () => {
    await app.dream('bob', { title: '鮑伯的夢' })
    openBob()
    expect(await screen.findByRole('link', { name: /鮑伯的夢/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '傳訊息' })).toHaveAttribute('href', '/messages/bob')
    await press('bob 的更多選項')
    await press('封鎖')
    const dialog = screen.getByRole('dialog', { name: '封鎖 bob' })
    await userEvent.click(within(dialog).getByRole('button', { name: '封鎖' }))
    expect(await screen.findByText('你封鎖了這個人，看不到彼此的夢和留言。')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /鮑伯的夢|傳訊息/ })).not.toBeInTheDocument()
    await press('解除封鎖 bob')
    expect(await screen.findByRole('link', { name: /鮑伯的夢/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '關注 bob' })).toBeInTheDocument()
    expect(await screen.findByText('1 個公開的夢')).toBeInTheDocument()
  })

  it('reports a person with a reason', async () => {
    openBob()
    await press('bob 的更多選項')
    await press('檢舉')
    const dialog = screen.getByRole('dialog', { name: '檢舉 bob' })
    const send = within(dialog).getByRole('button', { name: '送出檢舉' })
    expect(send).toBeDisabled()
    await userEvent.click(within(dialog).getByRole('radio', { name: '騷擾或霸凌' }))
    await userEvent.type(within(dialog).getByRole('textbox'), '一直留言')
    vi.spyOn(app.store, 'commit').mockRejectedValueOnce(new Error('down'))
    await userEvent.click(send)
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
    await userEvent.click(send)
    expect(await within(dialog).findByText('謝謝你的檢舉，管理員會查看。')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: '完成' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('lists followers with what one can do', async () => {
    await app.register('cat')
    for (const name of ['ann', 'cat']) await app.as(name).social.follow('bob')
    renderAt('/@bob/followers', <PeoplePage handle="bob" list="followers" />)
    const list = await screen.findByRole('list', { name: '關注者' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(within(list).queryByRole('button', { name: /ann/ })).not.toBeInTheDocument()
    await press('關注 cat')
    expect(await within(list).findByRole('button', { name: '已關注 cat' })).toBeInTheDocument()
  })

  it('lists friends with a way to write to them', async () => {
    const { unmount } = renderAt('/me/friends', <FriendsPage />)
    expect(await screen.findByText('還沒有好友')).toBeInTheDocument()
    unmount()
    await app.as('bob').social.follow('ann')
    const person = openBob()
    await press('回關 bob')
    await waitFor(async () => expect((await gateway().social.friends()).items).toHaveLength(1))
    person.unmount()
    renderAt('/me/friends', <FriendsPage />)
    expect(await screen.findByRole('link', { name: '傳訊息給 bob' })).toHaveAttribute('href', '/messages/bob')
  })
})
