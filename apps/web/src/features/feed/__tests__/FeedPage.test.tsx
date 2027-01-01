import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DreamView } from '@dreamer/core'
import { createLocalApp, renderAt } from '../../../test/local-app'
import { forgetPublicDream } from '../../public-dreams/public-dreams'
import { excerptOf } from '../excerpt'
import FeedPage from '../FeedPage'

const HEIGHT = 800

const Address = () => <output>{useLocation().search}</output>

const openFeed = (search = '') =>
  renderAt(
    `/feed${search}`,
    <>
      <FeedPage />
      <Address />
    </>,
  )

const pager = async (title: string) =>
  (await screen.findByRole('region', { name: title })).parentElement as HTMLElement

describe('feed', () => {
  let app: ReturnType<typeof createLocalApp>
  let dreams: DreamView[]

  beforeEach(async () => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(HEIGHT)
    HTMLElement.prototype.scrollTo = function (this: HTMLElement, options: ScrollToOptions) {
      this.scrollTop = options.top!
      fireEvent.scroll(this)
    } as typeof HTMLElement.prototype.scrollTo
    app = createLocalApp()
    await app.signIn('ann')
    dreams = []
    for (const title of ['丙', '乙', '甲']) dreams.unshift(await app.dream('ann', { title }))
  })

  it('moves one dream per arrow key and names it in the address', async () => {
    openFeed()
    const list = await pager('甲')
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(list.scrollTop).toBe(HEIGHT)
    expect(screen.getByRole('status', { name: '' })).toHaveTextContent(`?dream=${dreams[1].id}`)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(list.scrollTop).toBe(0)
  })

  it('passes an ad between dreams without naming it in the address', async () => {
    for (const title of ['丁', '戊']) dreams.unshift(await app.dream('ann', { title }))
    openFeed()
    const list = await pager('戊')
    for (let step = 0; step < 3; step++) fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(list.scrollTop).toBe(3 * HEIGHT)
    const ad = screen.getByRole('region', { name: '廣告：廣告招募中' })
    expect(ad).toContainElement(screen.getByRole('link', { name: '洽談合作' }))
    expect(screen.getByRole('status', { name: '' })).toHaveTextContent(`?dream=${dreams[2].id}`)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(screen.getByRole('status', { name: '' })).toHaveTextContent(`?dream=${dreams[3].id}`)
  })

  it('opens at the dream in the address', async () => {
    openFeed(`?dream=${dreams[2].id}`)
    const list = await pager('甲')
    await waitFor(() => expect(list.scrollTop).toBe(2 * HEIGHT))
  })

  it('stays on the dream on screen when an earlier one leaves', async () => {
    openFeed(`?dream=${dreams[2].id}`)
    const list = await pager('甲')
    await waitFor(() => expect(list.scrollTop).toBe(2 * HEIGHT))
    act(() => forgetPublicDream(dreams[0].id))
    expect(list.scrollTop).toBe(HEIGHT)
    expect(screen.getByRole('region', { name: '丙' }).querySelector('[data-current]')).not.toBeNull()
  })

  it('stays on the dream while a sheet is open', async () => {
    openFeed()
    const list = await pager('甲')
    await userEvent.click(screen.getAllByRole('button', { name: '看全文' })[0])
    expect(screen.getByRole('dialog', { name: '甲' })).toHaveTextContent('海底的月亮')
    act(() => void fireEvent.keyDown(window, { key: 'ArrowDown' }))
    expect(list.scrollTop).toBe(0)
  })

  it('moves one dream per wheel gesture and leaves the browser zoom alone', async () => {
    openFeed()
    const list = await pager('甲')
    expect(fireEvent.wheel(list, { deltaY: 200 })).toBe(false)
    fireEvent.wheel(list, { deltaY: 200 })
    expect(list.scrollTop).toBe(HEIGHT)
    expect(fireEvent.wheel(list, { deltaY: 200, ctrlKey: true })).toBe(true)
  })

  it('leaves the wheel to an open sheet', async () => {
    openFeed()
    const list = await pager('甲')
    await userEvent.click(screen.getAllByRole('button', { name: '看留言' })[0])
    expect(fireEvent.wheel(screen.getByRole('dialog', { name: '留言' }), { deltaY: 400 })).toBe(true)
    expect(list.scrollTop).toBe(0)
  })

  it('shows how many comments a dream has and follows a new one', async () => {
    const comment = { target_type: 'dream', target_id: dreams[0].id, content: '第一則' } as const
    await app.as('ann').comments.create(comment)
    openFeed()
    await userEvent.click(await screen.findByRole('button', { name: '看留言，1 則' }))
    await userEvent.type(await screen.findByRole('textbox', { name: '留言' }), '第二則')
    await userEvent.click(screen.getByRole('button', { name: '送出' }))
    expect(await screen.findByRole('button', { name: '看留言，2 則', hidden: true })).toHaveTextContent('2')
  })

  it('fills only the dream on screen and its neighbours', async () => {
    openFeed()
    await pager('甲')
    const filled = () => screen.getAllByRole('article', { hidden: true })
    expect(filled()).toHaveLength(2)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(filled()).toHaveLength(3)
  })

  it('takes the focus along to the next dream', async () => {
    openFeed()
    await pager('甲')
    screen.getAllByRole('button', { name: '看全文' })[0].focus()
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(screen.getByRole('region', { name: '乙' })).toHaveFocus()
  })

  it('loads again after a failure', async () => {
    vi.spyOn(app.store.dreams, 'find').mockRejectedValueOnce(new Error('down'))
    openFeed()
    await userEvent.click(await screen.findByRole('button', { name: '重試' }))
    expect(await pager('甲')).toBeInTheDocument()
  })

  it('says so when nobody has shared a dream', async () => {
    for (const { id } of dreams) await app.as('ann').dreams.delete(id)
    openFeed()
    expect(await screen.findByText('這裡還沒有夢')).toBeInTheDocument()
  })
})

describe('feed text', () => {
  it('keeps short text whole and cuts long text between characters', () => {
    expect(excerptOf('海底\n\n的月亮')).toBe('海底 的月亮')
    expect(excerptOf('👨‍👩‍👧'.repeat(200))).toBe(`${'👨‍👩‍👧'.repeat(140)}…`)
  })
})
