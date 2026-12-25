import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { createLocalApp, renderAt } from '../../../test/local-app'
import SearchPage from '../SearchPage'

describe('search page', () => {
  beforeEach(async () => {
    const app = createLocalApp()
    await app.signIn('ann')
    await app.dream('ann', { title: '海底' })
    await app.dream('ann', { title: '山頂', description: '很高的地方' })
  })

  it('keeps the query in the box and searches again from there', async () => {
    const { router } = renderAt('/search?q=海底', <SearchPage />)
    expect(await screen.findByText('共 1 則')).toBeInTheDocument()
    const box = screen.getByRole('searchbox', { name: '搜尋' })
    expect(box).toHaveValue('海底')
    await userEvent.clear(box)
    await userEvent.type(box, '沒有這個{Enter}')
    expect(await screen.findByText('找不到符合的夢境')).toBeInTheDocument()
    await waitFor(() => expect(new URLSearchParams(router.state.location.search).get('q')).toBe('沒有這個'))
  })

  it('lists nothing before a search', () => {
    renderAt('/search', <SearchPage />)
    expect(screen.getByRole('searchbox', { name: '搜尋' })).toHaveValue('')
    expect(screen.queryByRole('list', { name: '搜尋結果' })).not.toBeInTheDocument()
  })
})
