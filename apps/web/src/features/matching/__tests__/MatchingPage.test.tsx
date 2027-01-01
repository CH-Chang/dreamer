import type { Gateway, MatchChat, MatchDay, MatchProfile, MatchProfileInput, MessageView, Stranger } from '@dreamer/core'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { refreshThread, matchKey, useMessages } from '../../../stores/messages'
import { gateway, useSession } from '../../../stores/session'
import { createLocalApp, renderAt } from '../../../test/local-app'
import { useOutbox } from '../../messages/outbox'
import MatchingPage from '../MatchingPage'

vi.mock('../../../app/google-access', () => ({ authorize: vi.fn(), driveScope: 'drive', prepareGoogle: async () => {} }))
vi.mock('../../../app/drive-files', () => ({ uploadMedia: vi.fn(), deleteMedia: vi.fn() }))
vi.mock('../../../app/server-gateway', () => ({ fetchServer: vi.fn() }))

const details: MatchProfileInput = {
  gender: 'female',
  birthYear: 1995,
  region: 'taipei',
  friends: [],
  romance: null,
  wantedRegions: [],
  minAge: 18,
  maxAge: null,
}
const profile: MatchProfile = { ...details, joinedAt: '2026-01-01T00:00:00Z', genderChangeableAt: null }

const strangerOf = (code: string, alias: string): Stranger => ({
  code,
  alias,
  seed: `seal-${code}`,
  ageBand: '25 到 29 歲',
  region: 'tainan',
  gender: null,
  likeness: 'strong',
  omens: ['sea'],
})

const chatOf = (fields: Partial<MatchChat> = {}): MatchChat => ({
  code: 'c1',
  stranger: strangerOf('c1', '霧中的燈'),
  stage: 1,
  exchanges: 2,
  nextStageAt: 5,
  dreams: null,
  traits: null,
  wantsReveal: false,
  otherWantsReveal: false,
  handle: null,
  state: 'open',
  closesAt: null,
  last: null,
  unread: 0,
  readUpTo: null,
  updated_at: '2026-01-02T00:00:00Z',
  ...fields,
})

const said: MessageView = {
  id: 'm1',
  clientId: 'their-1',
  text: '看 https://example.com/me',
  attachment: null,
  is_mine: false,
  created_at: '2026-01-02T00:00:00Z',
}

const show = (code = '') =>
  renderAt(
    `/messages/dream-friends${code && `/${code}`}`,
    <Routes>
      <Route path="/messages/dream-friends/:code?" element={<MatchingPage />} />
    </Routes>,
  )
const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))

describe('matching page', () => {
  let saved: MatchProfile | null
  let day: MatchDay
  let chat: MatchChat
  let items: MessageView[]
  let app: ReturnType<typeof createLocalApp>

  const matching = {
    profile: vi.fn(async () => saved),
    join: vi.fn(async (input: MatchProfileInput) => (saved = { ...profile, ...input })),
    leave: vi.fn(async () => {
      saved = null
    }),
    today: vi.fn(async () => ({ ...day })),
    invite: vi.fn(async (_code: string): Promise<MatchChat | null> => null),
    skip: vi.fn(async () => {}),
    accept: vi.fn(async () => chat),
    decline: vi.fn(async () => {}),
    chats: vi.fn(async () => ({ items: [], nextCursor: null })),
    chat: vi.fn(async () => chat),
    messages: vi.fn(async () => ({ items, nextCursor: null })),
    send: vi.fn(async ({ clientId, text }: { code: string; clientId: string; text: string }) => {
      const message = { ...said, id: clientId, clientId, text, is_mine: true, created_at: '2026-01-03T00:00:00Z' }
      items = [message, ...items]
      return message
    }),
    read: vi.fn(async () => {}),
    setReveal: vi.fn(async (_code: string, wantsReveal: boolean) => (chat = { ...chat, wantsReveal })),
    close: vi.fn(async () => {
      chat = { ...chat, state: 'closed' }
    }),
    block: vi.fn(async () => {}),
    report: vi.fn(async () => {}),
  } satisfies Gateway['matching']

  beforeEach(async () => {
    vi.clearAllMocks()
    saved = profile
    day = {
      suggestions: [
        { ...strangerOf('c1', '霧中的燈'), state: 'new' },
        { ...strangerOf('c2', '遠方的船'), state: 'new' },
      ],
      invitations: [],
      missingDreams: 0,
      nextAt: new Date(Date.now() + 3_600_000).toISOString(),
    }
    chat = chatOf()
    items = []
    app = createLocalApp()
    await app.register('bob')
    await app.signIn('ann')
    useSession.setState({ gateway: { ...gateway(), matching } })
  })

  it('joins only with a chosen gender, and explains romance before it is on', async () => {
    saved = null
    show()
    const join = await screen.findByRole('button', { name: '加入夢友' })
    await userEvent.type(screen.getByRole('textbox', { name: '出生年' }), '1995')
    await userEvent.click(screen.getByLabelText('你的地區'))
    await userEvent.click(await screen.findByRole('option', { name: /臺北|台北/ }))
    expect(join).toBeDisabled()
    await userEvent.click(
      within(screen.getByRole('group', { name: '性別' })).getByRole('button', { name: '不透露' }),
    )
    const romance = screen.getByRole('checkbox', { name: '發展感情' })
    expect(romance).not.toBeChecked()
    await userEvent.click(romance)
    expect(screen.getByRole('alert')).toHaveTextContent('可能猜得到')
    expect(romance).not.toBeChecked()
    await press('知道了，開啟')
    expect(romance).toBeChecked()
    await userEvent.click(
      within(screen.getByRole('group', { name: '發展感情的對象' })).getByRole('button', { name: '女性' }),
    )
    await userEvent.click(join)
    await waitFor(() =>
      expect(matching.join).toHaveBeenCalledWith({
        ...details,
        gender: 'private',
        region: expect.any(String),
        romance: ['female'],
      }),
    )
    expect(await screen.findByRole('heading', { name: '今天的夢友' })).toBeInTheDocument()
  })

  it('needs one wish', async () => {
    saved = null
    show()
    await userEvent.click(await screen.findByRole('checkbox', { name: '交朋友' }))
    expect(screen.getByText('至少要開啟一項。')).toBeInTheDocument()
  })

  it('locks the gender until it can change again', async () => {
    saved = { ...profile, genderChangeableAt: new Date(Date.now() + 86_400_000).toISOString() }
    show()
    await press('更改條件')
    expect(within(screen.getByRole('group', { name: '性別' })).getByRole('button', { name: '男性' })).toBeDisabled()
  })

  it('invites and skips people of today', async () => {
    show()
    await press('想聊聊 霧中的燈')
    expect(await screen.findByText('已邀請，等對方回應')).toBeInTheDocument()
    await press('略過 遠方的船')
    await waitFor(() => expect(screen.queryByText('遠方的船')).not.toBeInTheDocument())
    expect(matching.skip).toHaveBeenCalledWith('c2')
  })

  it('opens the chat when both invited each other', async () => {
    matching.invite.mockResolvedValueOnce(chat)
    const { router } = show()
    await press('想聊聊 霧中的燈')
    await waitFor(() => expect(router.state.location.pathname).toBe('/messages/dream-friends/c1'))
  })

  it('accepts an invitation and declines another', async () => {
    day = { ...day, suggestions: [], invitations: [strangerOf('c1', '霧中的燈'), strangerOf('c2', '遠方的船')] }
    const { router } = show()
    await press('婉拒 遠方的船')
    await waitFor(() => expect(screen.queryByText('遠方的船')).not.toBeInTheDocument())
    await press('接受 霧中的燈')
    await waitFor(() => expect(router.state.location.pathname).toBe('/messages/dream-friends/c1'))
  })

  it('says how many dreams are missing', async () => {
    day = { ...day, suggestions: [], missingDreams: 2 }
    show()
    expect(await screen.findByText(/再公開 2 個夢/)).toBeInTheDocument()
  })

  it('chats in plain text, without links or files', async () => {
    items = [said]
    show('c1')
    const thread = await screen.findByRole('region', { name: '對話內容' })
    expect(within(thread).getByText(said.text)).toBeInTheDocument()
    expect(within(thread).queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('選擇檔案')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '錄音' })).not.toBeInTheDocument()
    await userEvent.type(screen.getByRole('textbox', { name: '訊息' }), '晚安')
    await press('傳送')
    await waitFor(() =>
      expect(matching.send).toHaveBeenCalledWith({ code: 'c1', clientId: expect.any(String), text: '晚安' }),
    )
    expect(matching.read).toHaveBeenCalledTimes(0)
  })

  it('tells when a stage opens and shows what it holds', async () => {
    show('c1')
    expect(await screen.findByText('再聊 3 個來回，就能讀到你們最像的夢')).toBeInTheDocument()
    const dream = { title: '燈塔', description: '海邊的光', date: '2026-01-01' }
    chat = chatOf({ stage: 2, exchanges: 5, nextStageAt: 15, dreams: { mine: dream, theirs: { ...dream, title: '沙灘' } } })
    await act(() => refreshThread(matchKey('c1')))
    await press(/新的星亮了/)
    const stars = await screen.findByRole('dialog', { name: '星圖' })
    expect(within(stars).getByText('沙灘')).toBeInTheDocument()
    expect(within(stars).getByText('再聊 10 個來回就會打開')).toBeInTheDocument()
  })

  it('asks to be known, takes it back, and reveals once both asked', async () => {
    chat = chatOf({ stage: 4, exchanges: 30, nextStageAt: null, otherWantsReveal: true })
    show('c1')
    const request = await screen.findByRole('group', { name: '認出彼此' })
    expect(request).toHaveTextContent('對方想認出你')
    await userEvent.click(within(request).getByRole('button', { name: '認出彼此' }))
    await press('收回')
    expect(matching.setReveal.mock.calls).toEqual([
      ['c1', true],
      ['c1', false],
    ])
    chat = { ...chat, handle: 'bob', state: 'closed' }
    await act(() => refreshThread(matchKey('c1')))
    expect(await screen.findByRole('heading', { name: '你們認出彼此了' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '繼續聊天' })).toHaveAttribute('href', '/messages/bob')
  })

  it('marks a message read whose number arrives after the message', async () => {
    items = [said]
    show('c1')
    await screen.findByRole('region', { name: '對話內容' })
    chat = chatOf({ unread: 1 })
    await act(() => refreshThread(matchKey('c1')))
    await waitFor(() => expect(matching.read).toHaveBeenCalledWith('c1', 'm1'))
  })

  it('hands a message that failed at the reveal to the conversation', async () => {
    const waiting = { clientId: 'x', handle: matchKey('c1'), text: '剛好', file: null, progress: 0, error: null, created_at: '' }
    useOutbox.setState({ items: [{ ...waiting, phase: 'sending' }] })
    chat = chatOf({ stage: 4, exchanges: 30, nextStageAt: null, handle: 'bob', state: 'closed' })
    show('c1')
    await screen.findByRole('heading', { name: '你們認出彼此了' })
    expect(useOutbox.getState().items).toMatchObject([{ handle: matchKey('c1') }])
    act(() => useOutbox.setState({ items: [{ ...waiting, phase: 'failed' }] }))
    expect(useOutbox.getState().items).toMatchObject([{ handle: 'bob', phase: 'failed' }])
    act(() => useOutbox.setState({ items: [] }))
  })

  it('takes the news off the badge once the reveal was seen', async () => {
    chat = chatOf({ stage: 4, exchanges: 30, nextStageAt: null, handle: 'bob', state: 'closed' })
    useMessages.setState({ unread: { open: 0, requests: 0, matches: 1 } })
    show('c1')
    expect(await screen.findByRole('heading', { name: '你們認出彼此了' })).toBeInTheDocument()
    await waitFor(() => expect(useMessages.getState().unread.matches).toBe(0))
  })

  it('asks again for the new day while the clock of the server is behind', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    day = { ...day, nextAt: new Date(Date.now() - 1000).toISOString() }
    show()
    await vi.waitFor(() => expect(matching.today).toHaveBeenCalled())
    await vi.advanceTimersByTimeAsync(150_000)
    vi.useRealTimers()
    expect(matching.today.mock.calls.length).toBeGreaterThan(2)
  })

  it('asks again when the new day could not be loaded', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    day = { ...day, nextAt: new Date(Date.now() - 1000).toISOString() }
    show()
    await vi.waitFor(() => expect(matching.today).toHaveBeenCalled())
    await vi.advanceTimersByTimeAsync(1000)
    const before = matching.today.mock.calls.length
    matching.today.mockRejectedValueOnce(new Error('offline'))
    await vi.advanceTimersByTimeAsync(130_000)
    vi.useRealTimers()
    expect(matching.today.mock.calls.length).toBeGreaterThan(before + 1)
  })

  it('reports one message by the code of the chat', async () => {
    items = [said]
    show('c1')
    await press('訊息選項')
    await press('檢舉')
    await userEvent.click(screen.getByRole('radio', { name: '騷擾或霸凌' }))
    await press('送出檢舉')
    expect(await screen.findByText(/謝謝你的檢舉/)).toBeInTheDocument()
    expect(matching.report).toHaveBeenCalledWith({ code: 'c1', messageId: 'm1', reason: 'harassment', note: '' })
  })

  it('warns before a quiet chat closes, and hides the dreams of someone who left', async () => {
    chat = chatOf({ stage: 2, exchanges: 6, nextStageAt: 15, closesAt: '2026-01-09T00:00:00Z' })
    show('c1')
    expect(await screen.findByText(/聊天快要結束了/)).toBeInTheDocument()
    await press(/^星圖/)
    expect(screen.getByText('現在看不到了。')).toBeInTheDocument()
  })

  it('ends a chat', async () => {
    show('c1')
    await press('聊天選項')
    await press('結束聊天')
    await press('結束')
    expect(await screen.findByText('這段聊天已經結束。')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: '訊息' })).not.toBeInTheDocument()
  })

  it('leaves matching', async () => {
    show()
    await press('離開夢友')
    await press('離開')
    expect(await screen.findByRole('button', { name: '加入夢友' })).toBeInTheDocument()
  })
})
