import { DomainError } from '@dreamer/core'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useNavigate } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { gateway } from '../../../stores/session'
import { createLocalApp, renderAt } from '../../../test/local-app'
import { changeRelation } from '../../social/relations'
import ExplorePage from '../ExplorePage'

function Back() {
  const navigate = useNavigate()
  return <button onClick={() => navigate(-1)}>返回</button>
}

const fetchServer = vi.hoisted(() => vi.fn())
vi.mock('../../../app/server-gateway', () => ({ fetchServer }))

const openExplore = () =>
  renderAt(
    '/explore',
    <Routes>
      <Route path="/explore" element={<ExplorePage />} />
      <Route path="/feed" element={<Back />} />
    </Routes>,
  )

describe('explore', () => {
  beforeEach(async () => {
    fetchServer.mockReset().mockImplementation(async () => new Response('picture'))
    const app = createLocalApp()
    await app.signIn('ann')
    const drawn = await app.dream('ann', { title: '有漫畫' })
    const { id } = await gateway().artworks.begin({
      dreamId: drawn.id,
      kind: 'comic',
      mode: 'system',
      withCharacter: false,
    })
    await gateway().artworks.finish(id, 'drive://picture')
    await app.dream('ann', { title: '只有字' })
    app.signOut()
  })

  it('filters what is loaded', async () => {
    openExplore()
    expect(await screen.findByRole('link', { name: '有漫畫 漫畫' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '文字' }))
    expect(screen.getByRole('link', { name: /只有字/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '有漫畫 漫畫' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '影片' }))
    expect(screen.getByText('這裡還沒有夢')).toBeInTheDocument()
  })

  it('shows only the people one follows, and says how to begin', async () => {
    const app = createLocalApp()
    for (const name of ['bob', 'cat']) {
      await app.register(name)
      await app.dream(name, { title: `${name} 的夢` })
    }
    await app.signIn('ann')
    openExplore()
    const filter = screen.getByRole('button', { name: '關注中' })
    await userEvent.click(filter)
    expect(await screen.findByText(/還沒有關注任何人/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '看看大家的夢' }))
    expect(await screen.findByRole('link', { name: /cat 的夢/ })).toBeInTheDocument()
    expect(filter).toHaveAttribute('aria-pressed', 'false')

    await act(() => changeRelation('bob', { follows: false, followedBy: false, blocked: false }, 'follow'))
    await userEvent.click(filter)
    const tile = await screen.findByRole('link', { name: /bob 的夢/ })
    expect(tile).toHaveAttribute('href', expect.stringContaining('following=1'))
    expect(screen.queryByRole('link', { name: /cat 的夢/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '文字' }))
    expect(filter).toHaveAttribute('aria-pressed', 'true')
  })

  it('offers visitors no filter for people they follow', async () => {
    openExplore()
    expect(await screen.findByRole('link', { name: /只有字/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '關注中' })).not.toBeInTheDocument()
  })

  it('returns to the same place, filter and tile', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    openExplore()
    await userEvent.click(await screen.findByRole('button', { name: '漫畫' }))
    window.scrollY = 640
    await userEvent.click(screen.getByRole('link', { name: '有漫畫 漫畫' }))
    window.scrollY = 0
    await userEvent.click(screen.getByRole('button', { name: '返回' }))
    await waitFor(() => expect(screen.getByRole('link', { name: '有漫畫 漫畫' })).toHaveFocus())
    expect(scrollTo).toHaveBeenLastCalledWith(0, 640)
    expect(screen.getByRole('button', { name: '漫畫' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows a picture only once it is decoded', async () => {
    let finish = () => {}
    const decode = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
    HTMLImageElement.prototype.decode = decode
    openExplore()
    const tile = await screen.findByRole('link', { name: '有漫畫 漫畫' })
    await waitFor(() => expect(decode).toHaveBeenCalled())
    expect(tile.querySelector('img')).toBeNull()
    finish()
    await waitFor(() => expect(tile.querySelector('img')).toHaveAttribute('src', 'blob:media'))
  })

  it('shows the text of a dream whose picture cannot be read', async () => {
    HTMLImageElement.prototype.decode = () => Promise.reject(new Error('broken'))
    openExplore()
    const tile = await screen.findByRole('link', { name: '有漫畫 漫畫' })
    await waitFor(() => expect(tile).toHaveTextContent('海底的月亮'))
  })

  it('lets a dream whose picture is gone leave without a word', async () => {
    fetchServer.mockRejectedValue(new DomainError('not-found', '找不到媒體', 'gone'))
    openExplore()
    expect(await screen.findByRole('link', { name: /只有字/ })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('link', { name: /有漫畫/ })).not.toBeInTheDocument())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('leads to the people who dreamt', async () => {
    openExplore()
    const people = await screen.findByRole('list', { name: '作夢的人' })
    expect(await within(people).findByRole('link', { name: 'ann' })).toHaveAttribute('href', '/@ann')
  })
})
