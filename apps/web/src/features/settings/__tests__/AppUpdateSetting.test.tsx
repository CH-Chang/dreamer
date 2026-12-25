import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useAppUpdate } from '../../../platform/native/app-update-store'
import { AppUpdateSetting } from '../AppUpdateSetting'

const mocks = vi.hoisted(() => ({
  getInfo: vi.fn(),
  cleanup: vi.fn(),
  checkForUpdate: vi.fn(),
}))

vi.mock('@capacitor/app', () => ({ App: { getInfo: mocks.getInfo } }))
vi.mock('../../../platform/native/app-updater-plugin', () => ({
  AppUpdater: { cleanup: mocks.cleanup },
}))
vi.mock('../../../platform/native/app-update', () => ({ checkForUpdate: mocks.checkForUpdate }))

beforeEach(() => {
  vi.clearAllMocks()
  useAppUpdate.setState({ currentVersion: null, update: null, phase: 'idle', result: null })
  mocks.getInfo.mockResolvedValue({ version: 'v1.0.4' })
  mocks.cleanup.mockResolvedValue(undefined)
})

it('shows current version and reports when up to date', async () => {
  mocks.checkForUpdate.mockResolvedValue({ status: 'up-to-date' })
  render(<AppUpdateSetting />)
  expect(await screen.findByText('目前版本 v1.0.4')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '檢查更新' }))
  expect(await screen.findByText('目前已經是最新版本')).toBeInTheDocument()
})

it('reports failure on manual check error and opens update state when newer', async () => {
  mocks.checkForUpdate
    .mockResolvedValueOnce({ status: 'error' })
    .mockResolvedValueOnce({
      status: 'update',
      update: { version: 'v1.0.5', url: 'https://github.com/CH-Chang/dreamer/releases/download/v1.0.5/dreamer-v1.0.5.apk' },
    })
  render(<AppUpdateSetting />)
  fireEvent.click(screen.getByRole('button', { name: '檢查更新' }))
  expect(await screen.findByText('無法檢查更新，請確認網路連線後再試一次。')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '檢查更新' }))
  await waitFor(() => expect(useAppUpdate.getState().phase).toBe('available'))
  expect(useAppUpdate.getState().update?.version).toBe('v1.0.5')
})

it('ignores a stale check response after a newer check or download begins', async () => {
  let resolveStale!: (value: { status: 'up-to-date' }) => void
  mocks.checkForUpdate
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStale = resolve
        }),
    )
    .mockResolvedValueOnce({
      status: 'update',
      update: { version: 'v1.0.6', url: 'https://github.com/CH-Chang/dreamer/releases/download/v1.0.6/dreamer-v1.0.6.apk' },
    })

  const first = useAppUpdate.getState().check()
  await waitFor(() => expect(mocks.checkForUpdate).toHaveBeenCalledTimes(1))
  const second = useAppUpdate.getState().check({ manual: true })
  await second
  resolveStale({ status: 'up-to-date' })
  await first
  expect(useAppUpdate.getState().phase).toBe('available')
  expect(useAppUpdate.getState().update?.version).toBe('v1.0.6')
})
