import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sceneBus } from '../../shared/engraving'
import { useConnection } from '../../stores/connection'
import { useSession } from '../../stores/session'
import { createLocalApp, renderAt } from '../../test/local-app'
import { App } from '../App'

vi.mock('../google-access', () => ({ prepareGoogle: () => new Promise(() => {}) }))
vi.mock('../server-gateway', () => ({
  endServerSession: async () => {},
  fetchPasskeyRequest: vi.fn(),
  restoreServerSession: async () => {},
}))
vi.mock('../realtime', () => ({ startRealtime: () => () => {} }))

const open = (path: string) => renderAt(path, <App />)

const heading = (name: string | RegExp) => screen.findByRole('heading', { name, level: 1 })

describe('routing', () => {
  let app: ReturnType<typeof createLocalApp>

  beforeEach(() => {
    sessionStorage.clear()
    app = createLocalApp()
    app.signOut()
  })

  it.each([
    ['/about', '關於夢貘'],
    ['/privacy', '隱私權聲明'],
    ['/terms', '服務條款'],
    ['/explore', '探索'],
  ])('shows %s when logged out', async (path, name) => {
    open(path)
    expect(await heading(name)).toBeInTheDocument()
  })

  it('remembers a protected destination when logged out', async () => {
    open('/search?q=%E6%B5%B7')
    expect(await heading('夢貘')).toBeInTheDocument()
    expect(sessionStorage.getItem('dreamer_return_to')).toBe('/search?q=%E6%B5%B7')
  })

  it('shows signed-in people the calendar instead of the landing page', async () => {
    await app.signIn('ann')
    const { router } = open('/')
    expect(await heading(/年/)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/calendar')
  })

  it('returns to the remembered page after signing in', async () => {
    const { router } = open('/search?q=1')
    await heading('夢貘')
    await act(async () => void (await app.signIn('ann')))
    expect(await heading('搜尋結果')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?q=1')
    expect(sessionStorage.getItem('dreamer_return_to')).toBeNull()
  })

  it('opens an author by handle', async () => {
    await app.register('bob')
    await app.dream('bob', { title: '鮑伯的夢' })
    open('/@bob')
    expect(await heading('bob')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /鮑伯的夢/ })).toBeInTheDocument()
  })

  it('opens the people an author follows, and no other list', async () => {
    await app.register('bob')
    const { unmount } = open('/@bob/following')
    expect(await heading('關注中')).toBeInTheDocument()
    unmount()
    const { router } = open('/@bob/enemies')
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })

  it.each([
    ['/explore', 'explore'],
    ['/@bob', 'explore'],
    ['/about', 'quiet'],
  ])('sets the scene of %s to %s', (path, mood) => {
    open(path)
    expect(sceneBus.getMood()).toBe(mood)
  })

  it.each([
    [true, ['日曆', '探索', '夢境', '訊息', '我的']],
    [false, ['探索', '夢境', '登入']],
  ])('offers the main pages when signed in is %s', async (isSignedIn, names) => {
    if (isSignedIn) await app.signIn('ann')
    open('/explore')
    const links = within(screen.getByRole('navigation', { name: '主選單' })).getAllByRole('link')
    expect(links.map(({ textContent }) => textContent)).toEqual(names)
  })

  describe('with Google Drive', () => {
    beforeEach(() => useConnection.setState({ mode: 'drive', aiOffered: true }))
    afterEach(() => useConnection.setState({ mode: 'server', aiOffered: false }))

    it('offers the AI setup once before the calendar', async () => {
      useConnection.setState({ aiOffered: false })
      await app.signIn('ann')
      const { router } = open('/')
      expect(await heading('AI 設定')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: '先略過' }))
      expect(await heading(/年/)).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/calendar')
      expect(useConnection.getState().aiOffered).toBe(true)
    })

    it('offers the pages that work without a server', async () => {
      await app.signIn('ann')
      open('/calendar')
      const links = within(screen.getByRole('navigation', { name: '主選單' })).getAllByRole('link')
      expect(links.map(({ textContent }) => textContent)).toEqual(['日曆', '搜尋', '我的'])
    })

    it.each(['/explore', '/feed', '/@ann', '/admin', '/messages', '/messages/bob'])('has no page at %s', async (path) => {
      await app.signIn('ann')
      const { router } = open(path)
      expect(await heading(/年/)).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/calendar')
    })

    it('shows neither handles, quotas nor filters on my page', async () => {
      await app.signIn('ann')
      open('/me')
      expect(await heading('ann')).toBeInTheDocument()
      expect(screen.queryByText('@ann')).not.toBeInTheDocument()
      expect(screen.queryByRole('region', { name: '我的額度' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '私人' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '分享我的頁面' })).not.toBeInTheDocument()
    })
  })

  it('asks for a connection before anything else', async () => {
    useConnection.setState({ mode: null })
    open('/calendar')
    expect(await heading('夢要收在哪裡')).toBeInTheDocument()
    act(() => useConnection.setState({ mode: 'server' }))
    expect(await heading('夢貘')).toBeInTheDocument()
  })

  it('does not remember the page after an explicit logout', async () => {
    await app.signIn('ann')
    open('/me')
    await userEvent.click(await screen.findByRole('button', { name: '登出' }))
    expect(await heading('夢貘')).toBeInTheDocument()
    expect(sessionStorage.getItem('dreamer_return_to')).toBeNull()
  })

  it('remembers the page and shows a notice when the session expires', async () => {
    await app.signIn('ann')
    open('/calendar')
    await heading(/年/)
    act(() => useSession.getState().close(true))
    await waitFor(() => expect(sessionStorage.getItem('dreamer_return_to')).toBe('/calendar'))
    expect(screen.getByText('登入已過期，請重新登入')).toBeInTheDocument()
  })

  it('searches on Enter but not while composing', async () => {
    await app.signIn('ann')
    await app.dream('ann', { title: '海的夢' })
    open('/calendar')
    const input = await screen.findByRole('searchbox', { name: '搜尋' })
    await userEvent.type(input, '海')
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 })
    expect(input).toHaveValue('海')
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(await heading('搜尋結果')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /海的夢/ })).toBeInTheDocument()
  })
})
