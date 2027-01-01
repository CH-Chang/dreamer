import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { androidAppUrl } from '../../../shared/android-app'
import { sceneBus } from '../../../shared/engraving'
import { useSession } from '../../../stores/session'
import { createLocalApp, renderAt } from '../../../test/local-app'
import LandingPage from '../LandingPage'

vi.mock('../../../app/google-access', () => ({ prepareGoogle: () => new Promise(() => {}) }))

let app: ReturnType<typeof createLocalApp>

beforeEach(() => {
  app = createLocalApp()
  app.signOut()
  renderAt('/', <LandingPage />)
})

afterEach(() => vi.restoreAllMocks())

it('offers the title, the gallery, the legal pages and the Android app', () => {
  expect(screen.getByRole('heading', { name: '夢貘', level: 1 })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '探索' })).toHaveAttribute('href', '/explore')
  expect(screen.getByRole('link', { name: '隱私權聲明' })).toHaveAttribute('href', '/privacy')
  expect(screen.getByRole('link', { name: '服務條款' })).toHaveAttribute('href', '/terms')
  expect(screen.getByRole('link', { name: '下載 Android App' })).toHaveAttribute('href', androidAppUrl)
})

it('dives once at sign-in without holding the session back', async () => {
  const dive = vi.spyOn(sceneBus, 'dive').mockReturnValue(new Promise(() => {}))
  await act(async () => void (await app.signIn('ann')))
  act(() => useSession.getState().patchUser({ name: 'Ann' }))
  expect(dive).toHaveBeenCalledOnce()
  expect(useSession.getState().status).toBe('signed-in')
})
