import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useAppUpdate } from '../app-update-store'
import { UpdateDialog } from '../UpdateDialog'

const mocks = vi.hoisted(() => ({
  listeners: new Map<string, (event: unknown) => void>(),
  progress: null as ((event: { progress: number }) => void) | null,
  getInfo: vi.fn(),
  download: vi.fn(),
  canInstall: vi.fn(),
  openInstallSettings: vi.fn(),
  install: vi.fn(),
  cleanup: vi.fn(),
  checkForUpdate: vi.fn(),
}))

vi.mock('@capacitor/app', () => ({
  App: {
    getInfo: mocks.getInfo,
    addListener: async (name: string, listener: (event: unknown) => void) => {
      mocks.listeners.set(name, listener)
      return { remove: async () => mocks.listeners.delete(name) }
    },
  },
}))

vi.mock('../app-updater-plugin', () => ({
  AppUpdater: {
    download: mocks.download,
    canInstall: mocks.canInstall,
    openInstallSettings: mocks.openInstallSettings,
    install: mocks.install,
    cleanup: mocks.cleanup,
    addListener: async (_name: string, listener: (event: { progress: number }) => void) => {
      mocks.progress = listener
      return { remove: async () => (mocks.progress = null) }
    },
  },
}))

vi.mock('../app-update', () => ({ checkForUpdate: mocks.checkForUpdate }))

const release = {
  version: 'v1.0.5',
  url: 'https://github.com/CH-Chang/dreamer/releases/download/v1.0.5/dreamer-v1.0.5.apk',
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.listeners.clear()
  mocks.progress = null
  useAppUpdate.setState({ currentVersion: null, update: null, phase: 'idle', result: null })
  mocks.getInfo.mockResolvedValue({ version: 'v1.0.4' })
  mocks.cleanup.mockResolvedValue(undefined)
  mocks.canInstall.mockResolvedValue({ allowed: true })
  mocks.openInstallSettings.mockResolvedValue(undefined)
  mocks.install.mockResolvedValue(undefined)
  mocks.download.mockResolvedValue(undefined)
})

it('stays closed and cleans cache when no update is available', async () => {
  mocks.checkForUpdate.mockResolvedValue({ status: 'up-to-date' })
  render(<UpdateDialog />)
  await waitFor(() => expect(mocks.cleanup).toHaveBeenCalledOnce())
  expect(screen.queryByRole('alertdialog')).toBeNull()
})

it('downloads with progress and launches installer when allowed', async () => {
  mocks.checkForUpdate.mockResolvedValue({ status: 'update', update: release })
  let resolveDownload!: () => void
  mocks.download.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        resolveDownload = resolve
      }),
  )
  render(<UpdateDialog />)
  expect(await screen.findByRole('alertdialog', { name: '發現新版本 v1.0.5' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '立即更新' }))
  await waitFor(() => expect(mocks.download).toHaveBeenCalledWith({ url: release.url }))
  const fill = screen.getByRole('progressbar').firstElementChild
  expect(screen.getByText('正在準備下載…')).toBeInTheDocument()
  expect(fill).toHaveStyle({ width: '0%' })
  act(() => mocks.progress?.({ progress: 42 }))
  expect(screen.getByText('正在下載更新… 42%')).toBeInTheDocument()
  expect(fill).toHaveStyle({ width: '42%' })
  await act(async () => resolveDownload())
  await waitFor(() => expect(mocks.install).toHaveBeenCalledOnce())
  expect(screen.getByRole('button', { name: '立即安裝' })).toBeInTheDocument()
})

it('opens install settings when disallowed and installs on resume', async () => {
  mocks.checkForUpdate.mockResolvedValue({ status: 'update', update: release })
  mocks.canInstall.mockResolvedValueOnce({ allowed: false }).mockResolvedValueOnce({ allowed: true })
  render(<UpdateDialog />)
  fireEvent.click(await screen.findByRole('button', { name: '立即更新' }))
  await waitFor(() => expect(mocks.openInstallSettings).toHaveBeenCalledOnce())
  expect(mocks.install).not.toHaveBeenCalled()
  await act(async () => mocks.listeners.get('appStateChange')?.({ isActive: true }))
  await waitFor(() => expect(mocks.install).toHaveBeenCalledOnce())
})

it('lets the user retry after a download failure', async () => {
  mocks.checkForUpdate.mockResolvedValue({ status: 'update', update: release })
  mocks.download.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(undefined)
  render(<UpdateDialog />)
  fireEvent.click(await screen.findByRole('button', { name: '立即更新' }))
  expect(await screen.findByText('更新失敗，請確認網路連線後再試一次。')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '重試' }))
  await waitFor(() => expect(mocks.install).toHaveBeenCalledOnce())
})

it('stays open during download and ignores inactive resume events', async () => {
  mocks.checkForUpdate.mockResolvedValue({ status: 'update', update: release })
  let resolveDownload!: () => void
  mocks.download.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        resolveDownload = resolve
      }),
  )
  mocks.canInstall.mockResolvedValueOnce({ allowed: false }).mockResolvedValueOnce({ allowed: true })
  render(<UpdateDialog />)
  fireEvent.click(await screen.findByRole('button', { name: '立即更新' }))
  await waitFor(() => expect(mocks.download).toHaveBeenCalledOnce())
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.getByRole('progressbar')).toBeInTheDocument()
  await act(async () => resolveDownload())
  await waitFor(() => expect(mocks.openInstallSettings).toHaveBeenCalledOnce())
  await act(async () => mocks.listeners.get('appStateChange')?.({ isActive: false }))
  expect(mocks.install).not.toHaveBeenCalled()
})

it('ignores a second click in the same tick while download starts', async () => {
  mocks.checkForUpdate.mockResolvedValue({ status: 'update', update: release })
  mocks.download.mockImplementation(() => new Promise<void>(() => undefined))
  render(<UpdateDialog />)
  const button = await screen.findByRole('button', { name: '立即更新' })
  fireEvent.click(button)
  fireEvent.click(button)
  await waitFor(() => expect(mocks.download).toHaveBeenCalledOnce())
})
