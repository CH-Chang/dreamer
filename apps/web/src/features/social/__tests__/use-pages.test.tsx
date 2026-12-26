import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createLocalApp, renderAt } from '../../../test/local-app'
import { PagedList } from '../PagedList'
import { usePages } from '../use-pages'

const load = vi.fn()

function Names() {
  const pages = usePages<string>('names', load)
  return (
    <PagedList label="名字" pages={pages} empty="沒有人">
      {(name) => <li key={name}>{name}</li>}
    </PagedList>
  )
}

describe('paged list', () => {
  it('adds pages, and keeps the list when one fails', async () => {
    createLocalApp()
    load
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce({ items: ['ann'], nextCursor: '1' })
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce({ items: ['bob'], nextCursor: null })
    renderAt('/', <Names />)
    await userEvent.click(await screen.findByRole('button', { name: '重試' }))
    const more = await screen.findByRole('button', { name: '看更多' })
    await userEvent.click(more)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByText('ann')).toBeInTheDocument()
    await userEvent.click(more)
    expect(await screen.findByText('bob')).toBeInTheDocument()
    expect(load).toHaveBeenLastCalledWith('1')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
