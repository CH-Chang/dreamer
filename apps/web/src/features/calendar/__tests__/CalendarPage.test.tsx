import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { today } from '../../../shared/dates'
import { sceneBus } from '../../../shared/engraving'
import { useDrafts } from '../../../stores/drafts'
import { createLocalApp, renderAt } from '../../../test/local-app'
import CalendarPage from '../CalendarPage'

vi.mock('../../dreams/text-ai', () => ({ suggestTitlesQuietly: async () => [] }))

describe('calendar', () => {
  let app: ReturnType<typeof createLocalApp>

  beforeEach(async () => {
    useDrafts.setState({ drafts: {}, progress: {} })
    app = createLocalApp()
    await app.signIn('ann')
  })

  it('lists every dream of the day and opens an empty form for one more', async () => {
    await app.dream('ann', { date: today(), title: '夜裡' })
    await app.dream('ann', { date: today(), title: '午睡' })
    renderAt('/', <CalendarPage />)
    const list = await screen.findByRole('list', { name: '當日夢境' })
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('夜裡'),
      expect.stringContaining('午睡'),
    ])
    expect(screen.getByRole('button', { name: /2 個夢境/ })).toHaveAttribute('aria-current', 'date')

    await userEvent.click(screen.getByRole('button', { name: '再記一個夢' }))
    await userEvent.type(screen.getByRole('textbox', { name: '夢境內容' }), '黃昏')
    await userEvent.click(screen.getByRole('button', { name: '封進信裡' }))
    expect(screen.getByRole('radio', { name: '公開' })).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: '發布' }))
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(3))
    expect(screen.getByRole('button', { name: '再記一個夢' })).toBeInTheDocument()
  })

  it('offers no form when the month could not be read', async () => {
    vi.spyOn(app.store.dreams, 'find').mockRejectedValueOnce(new Error('down'))
    renderAt('/', <CalendarPage />)
    await userEvent.click(await screen.findByRole('button', { name: '重試' }))
    expect(await screen.findByRole('textbox', { name: '夢境內容' })).toBeInTheDocument()
  })

  it('keeps the text when saving fails and sends the letter only once it is saved', async () => {
    const fly = vi.spyOn(sceneBus, 'fly').mockResolvedValue()
    vi.spyOn(app.store, 'commit').mockRejectedValueOnce(new Error('down'))
    renderAt('/', <CalendarPage />)
    await userEvent.type(await screen.findByRole('textbox', { name: '夢境內容' }), '黑色的水')
    await userEvent.click(screen.getByRole('button', { name: '封進信裡' }))
    await userEvent.click(screen.getByRole('radio', { name: '私人' }))
    await userEvent.click(screen.getByRole('button', { name: '收進日記' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('請再按一次「收進日記」')
    expect(screen.getByRole('textbox', { name: '夢境內容' })).toHaveValue('黑色的水')
    expect(fly).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: '收進日記' }))
    expect(await screen.findByRole('list', { name: '當日夢境' })).toHaveTextContent('黑色的水')
    expect(fly).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'private')
  })

  it('changes the month by key and keeps the focus on the selected day', async () => {
    renderAt('/', <CalendarPage />)
    expect(screen.getByRole('button', { name: '下個月' })).toBeDisabled()
    screen.getByRole('button', { current: 'date' }).focus()
    await userEvent.keyboard('{PageUp}')
    expect(document.activeElement).toHaveAttribute('aria-pressed', 'true')
    expect(document.activeElement).toHaveAccessibleName(/月1日$/)
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toHaveAccessibleName(/月2日$/)
    await userEvent.keyboard('{PageDown}')
    expect(document.activeElement).toHaveAttribute('aria-current', 'date')
  })
})
