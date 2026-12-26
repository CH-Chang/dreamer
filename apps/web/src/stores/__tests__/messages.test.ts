import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createLocalApp } from '../../test/local-app'
import {
  forgetMessage,
  loadOlder,
  markRead,
  refreshAfterUnsend,
  refreshThread,
  refreshUnread,
  rememberMessage,
  useMessages,
  watchBox,
  watchConversation,
} from '../messages'
import { gateway, useSession } from '../session'

const PAGE = 30

describe('messages', () => {
  let app: ReturnType<typeof createLocalApp>
  let count = 0

  const send = (from: string, to: string, text: string) =>
    app.as(from).messages.send({ handle: to, clientId: `client-${++count}`, text })
  const sendMany = async (amount: number) => {
    for (let index = 0; index < amount; index++) await send('bob', 'ann', `第 ${index} 則`)
  }
  const thread = () => useMessages.getState().threads.bob
  const texts = () => thread().items.map(({ text }) => text)

  beforeEach(async () => {
    app = createLocalApp()
    await app.register('bob')
    await app.signIn('ann')
    await app.befriend('ann', 'bob')
  })

  it('loads older messages and keeps them when newer ones arrive', async () => {
    await sendMany(PAGE + 5)
    await refreshThread('bob')
    expect(thread().items).toHaveLength(PAGE)
    await loadOlder('bob')
    expect(thread()).toMatchObject({ cursor: null, loadingOlder: false })
    await send('bob', 'ann', '新的')
    await refreshThread('bob')
    expect(texts()).toHaveLength(PAGE + 6)
    expect(texts()[0]).toBe('新的')
    expect(texts().at(-1)).toBe('第 0 則')
  })

  it('starts over when more arrived than one page holds', async () => {
    await send('bob', 'ann', '很久以前')
    await refreshThread('bob')
    await sendMany(PAGE + 5)
    await refreshThread('bob')
    expect(thread().items).toHaveLength(PAGE)
    expect(thread().cursor).not.toBeNull()
  })

  it('takes away an old message that was unsent', async () => {
    const { id } = await send('bob', 'ann', '收回我')
    await sendMany(PAGE)
    const leave = watchConversation('bob')
    await refreshThread('bob')
    await loadOlder('bob')
    expect(texts()).toContain('收回我')
    await app.as('bob').messages.unsend(id)
    refreshAfterUnsend('bob')
    await vi.waitFor(() => expect(texts()).not.toContain('收回我'))
    expect(texts()).toHaveLength(PAGE)
    leave()
  })

  it('does not lose a message sent while an older answer was on its way', async () => {
    await send('bob', 'ann', '嗨')
    await refreshThread('bob')
    const older = await gateway().messages.list('bob')
    let answer = (_page: typeof older) => {}
    const list = vi.fn().mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    const { messages } = gateway()
    list.mockImplementation(messages.list)
    useSession.setState({
      gateway: {
        ...gateway(),
        messages: new Proxy(messages, {
          get: (target, name) => (name === 'list' ? list : target[name as keyof typeof target]),
        }),
      },
    })
    const running = refreshThread('bob')
    await vi.waitFor(() => expect(list).toHaveBeenCalled())
    const sent = await send('ann', 'bob', '你好')
    rememberMessage('bob', sent)
    answer(older)
    await running
    expect(texts()).toEqual(['你好', '嗨'])
    forgetMessage('bob', sent.id)
    expect(texts()).toEqual(['嗨'])
  })

  it('marks what was seen as read, once', async () => {
    const { id } = await send('bob', 'ann', '嗨')
    await refreshUnread()
    expect(useMessages.getState().unread).toEqual({ open: 1, requests: 0, matches: 0 })
    await refreshThread('bob')
    await Promise.all([markRead('bob'), markRead('bob')])
    await refreshUnread()
    expect(useMessages.getState().unread.open).toBe(0)
    expect((await app.as('bob').messages.open('ann')).readUpTo).toBe(id)
  })

  it('forgets everything with the account', async () => {
    await send('bob', 'ann', '嗨')
    const leave = watchBox('open')
    await refreshThread('bob')
    app.signOut()
    expect(useMessages.getState()).toMatchObject({ threads: {}, unread: { open: 0 }, boxes: { open: { items: [] } } })
    leave()
  })
})
