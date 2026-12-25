import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createLocalApp, renderAt } from '../../../test/local-app'
import PersonPage from '../PersonPage'

describe('author page', () => {
  let app: ReturnType<typeof createLocalApp>

  beforeEach(async () => {
    app = createLocalApp()
    await app.signIn('ann')
  })

  it('shows who it is and only their public dreams', async () => {
    await app.dream('ann', { title: '給大家' })
    await app.dream('ann', { title: '給自己', visibility: 'private' })
    renderAt('/@ann', <PersonPage handle="ann" />)
    expect(await screen.findByRole('heading', { name: 'ann' })).toBeInTheDocument()
    expect(screen.getByText('1 個公開的夢')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /給大家/ })).toHaveAttribute('href', expect.stringContaining('author=ann'))
    expect(screen.queryByRole('link', { name: /給自己/ })).not.toBeInTheDocument()
  })

  it('says so when nobody has the handle', async () => {
    renderAt('/@nobody', <PersonPage handle="nobody" />)
    expect(await screen.findByRole('heading', { name: '找不到這位作夢的人' })).toBeInTheDocument()
  })
})
