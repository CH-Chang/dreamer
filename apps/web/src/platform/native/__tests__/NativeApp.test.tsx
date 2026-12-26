import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode, useRef, useState, type ReactNode } from 'react'
import { BrowserRouter, useNavigate } from 'react-router-dom'
import type { User } from '@dreamer/core'
import { useSession } from '../../../stores/session'
import { chooseTheme } from '../../../stores/theme'
import { useBackLayer } from '../back-layers'
import NativeApp from '../NativeApp'

const native = vi.hoisted(() => ({
  listeners: new Map<string, (event: unknown) => void>(),
  exitApp: vi.fn(),
  setStyle: vi.fn(async () => undefined),
  choose: vi.fn(async () => undefined),
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => 'android' },
  SystemBars: { setStyle: native.setStyle },
  SystemBarsStyle: { Light: 'LIGHT', Dark: 'DARK' },
  registerPlugin: () => ({ choose: native.choose }),
}))
vi.mock('../site', () => ({ siteOrigin: 'https://dreamer.example' }))
vi.mock('../app-update', () => ({ checkForUpdate: async () => ({ status: 'up-to-date' }) }))
vi.mock('../app-updater-plugin', () => ({
  AppUpdater: { cleanup: vi.fn(async () => undefined) },
}))
vi.mock('@capacitor/app', () => ({
  App: {
    exitApp: native.exitApp,
    getInfo: async () => ({ version: '1.0.4', build: '1', id: 'app.dreamer.journal', name: '夢貘' }),
    addListener: async (name: string, listener: (event: unknown) => void) => {
      native.listeners.set(name, listener)
      return { remove: async () => native.listeners.get(name) === listener && native.listeners.delete(name) }
    },
  },
}))

const emit = (name: string, event: unknown = {}) => act(async () => native.listeners.get(name)!(event))
const press = () => emit('backButton')

const pressTwice = () =>
  act(async () => {
    native.listeners.get('backButton')!({})
    native.listeners.get('backButton')!({})
  })

const exitDialog = () => screen.queryByRole('alertdialog', { name: '要離開夢貘嗎？' })

function Sheet({ name, onRefuse }: { name: string; onRefuse?: () => void }) {
  const [open, setOpen] = useState(false)
  const surface = useRef<HTMLDivElement>(null)
  useBackLayer(open, onRefuse ?? (() => setOpen(false)), surface)
  return (
    <>
      <button onClick={() => setOpen(true)}>開啟{name}</button>
      {open && <div ref={surface} role="region" aria-label={name} />}
    </>
  )
}

let goTo: ReturnType<typeof useNavigate>

function Pages() {
  goTo = useNavigate()
  return null
}

const signInAs = (id: string | null) =>
  act(() => useSession.setState({ status: id ? 'signed-in' : 'signed-out', user: id ? ({ id } as User) : null }))

async function start(path: string, children?: ReactNode) {
  history.replaceState({ idx: 0 }, '', path)
  signInAs('nobody')
  signInAs('ann')
  render(
    <StrictMode>
      <BrowserRouter>
        <Pages />
        <NativeApp />
        {children}
      </BrowserRouter>
    </StrictMode>,
  )
  await act(async () => {})
}

const visit = (path: string, state?: object) => act(async () => goTo(path, { state }))

beforeEach(() => native.exitApp.mockClear())

describe('back order', () => {
  it('closes the topmost layer first and leaves the page alone', async () => {
    await start('/calendar', [<Sheet key="a" name="選單" />, <Sheet key="b" name="留言" />])
    await visit('/explore')
    fireEvent.click(screen.getByText('開啟留言'))
    fireEvent.click(screen.getByText('開啟選單'))
    await press()
    expect(screen.queryByRole('region', { name: '選單' })).toBeNull()
    expect(screen.getByRole('region', { name: '留言' })).toBeInTheDocument()
    await press()
    expect(screen.queryByRole('region', { name: '留言' })).toBeNull()
    expect(location.pathname).toBe('/explore')
    expect(exitDialog()).toBeNull()
  })

  it('leaves full-screen media before anything else', async () => {
    await start('/calendar', <Sheet name="留言" />)
    fireEvent.click(screen.getByText('開啟留言'))
    const exitFullscreen = vi.fn()
    Object.assign(document, { exitFullscreen })
    Object.defineProperty(document, 'fullscreenElement', { value: document.body, configurable: true })
    await press()
    Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true })
    expect(exitFullscreen).toHaveBeenCalledOnce()
    expect(screen.getByRole('region', { name: '留言' })).toBeInTheDocument()
  })

  it('goes back in the history before going to the calendar', async () => {
    await start('/explore')
    await visit('/dream/1')
    await press()
    await waitFor(() => expect(location.pathname).toBe('/explore'))
    await press()
    expect(location.pathname).toBe('/calendar')
    expect(exitDialog()).toBeNull()
  })

  it.each(['/explore', '/feed', '/me'])('goes from the tab %s to the calendar', async (tab) => {
    await start(tab)
    await press()
    expect(location.pathname).toBe('/calendar')
    expect(exitDialog()).toBeNull()
  })

  it('does not walk back through the tabs', async () => {
    await start('/calendar')
    for (const tab of ['/explore', '/messages', '/me', '/feed?dream=1']) await visit(tab)
    await press()
    expect(location.pathname).toBe('/calendar')
    await press()
    expect(exitDialog()).toBeInTheDocument()
  })

  it('returns from a feed to the gallery it was opened in', async () => {
    await start('/calendar')
    await visit('/explore')
    await visit('/feed?dream=1', { opened: true })
    await press()
    await waitFor(() => expect(location.pathname).toBe('/explore'))
  })

  it('goes home from a page opened by a link', async () => {
    await start('/dream/1')
    await press()
    expect(location.pathname).toBe('/calendar')
    expect(exitDialog()).toBeNull()
  })

  it('asks on the calendar and exits only when confirmed', async () => {
    await start('/calendar')
    await press()
    expect(exitDialog()).toBeInTheDocument()
    expect(native.exitApp).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '離開' }))
    expect(native.exitApp).toHaveBeenCalledOnce()
  })

  it('stays when back is pressed while the exit dialog is open', async () => {
    await start('/calendar')
    await press()
    await press()
    await waitFor(() => expect(exitDialog()).toBeNull())
    expect(native.exitApp).not.toHaveBeenCalled()
    await press()
    expect(exitDialog()).toBeInTheDocument()
  })

  it('takes visitors from a tab to the landing page', async () => {
    await start('/explore')
    signInAs(null)
    await press()
    expect(location.pathname).toBe('/')
    await press()
    expect(exitDialog()).toBeInTheDocument()
  })

  it('never returns to pages of the previous account', async () => {
    await start('/calendar')
    await visit('/settings')
    signInAs(null)
    await press()
    expect(location.pathname).toBe('/')
    await press()
    expect(exitDialog()).toBeInTheDocument()
  })
})

describe('fast double presses', () => {
  it('closes two layers, not one layer twice', async () => {
    await start('/calendar', [<Sheet key="a" name="選單" />, <Sheet key="b" name="留言" />])
    fireEvent.click(screen.getByText('開啟留言'))
    fireEvent.click(screen.getByText('開啟選單'))
    await pressTwice()
    expect(screen.queryAllByRole('region')).toHaveLength(0)
    expect(exitDialog()).toBeNull()
  })

  it('closes the last layer and then asks', async () => {
    await start('/calendar', <Sheet name="留言" />)
    fireEvent.click(screen.getByText('開啟留言'))
    await pressTwice()
    expect(screen.queryByRole('region')).toBeNull()
    expect(exitDialog()).toBeInTheDocument()
  })

  it('asks and stays, without exiting', async () => {
    await start('/calendar')
    await pressTwice()
    await waitFor(() => expect(exitDialog()).toBeNull())
    expect(native.exitApp).not.toHaveBeenCalled()
  })

  it('keeps a layer that refuses to close, so unsaved text survives', async () => {
    const askDiscard = vi.fn()
    await start('/calendar', <Sheet name="編輯" onRefuse={askDiscard} />)
    await visit('/dream/1')
    fireEvent.click(screen.getByText('開啟編輯'))
    await pressTwice()
    expect(askDiscard).toHaveBeenCalledTimes(2)
    expect(location.pathname).toBe('/dream/1')
    expect(exitDialog()).toBeNull()
  })
})

describe('predictive back gesture', () => {
  it('shrinks the top layer with the finger and closes it on release', async () => {
    await start('/calendar', <Sheet name="留言" />)
    fireEvent.click(screen.getByText('開啟留言'))
    const sheet = screen.getByRole('region')
    await emit('edgeGesture', { phase: 'progress', progress: 0.5, swipeEdge: 'left' })
    expect(sheet.style.scale).toBe('0.96')
    await emit('edgeGesture', { phase: 'cancel', progress: 0.5, swipeEdge: 'left' })
    expect(sheet.style.scale).toBe('')
    expect(sheet).toBeInTheDocument()
    await emit('edgeGesture', { phase: 'commit', progress: 1, swipeEdge: 'left' })
    expect(sheet).not.toBeInTheDocument()
  })

  it('follows the same order as the button', async () => {
    await start('/explore')
    await emit('edgeGesture', { phase: 'commit', swipeEdge: 'none' })
    expect(location.pathname).toBe('/calendar')
    await emit('edgeGesture', { phase: 'commit', swipeEdge: 'none' })
    expect(exitDialog()).toBeInTheDocument()
  })
})

it('dresses the system bars and the start screen like the page', async () => {
  render(<BrowserRouter><NativeApp /></BrowserRouter>)
  await waitFor(() => expect(native.setStyle).toHaveBeenLastCalledWith({ style: 'DARK' }))
  act(() => chooseTheme('light'))
  expect(native.setStyle).toHaveBeenLastCalledWith({ style: 'LIGHT' })
  expect(native.choose).toHaveBeenLastCalledWith({ choice: 'light' })
  act(() => chooseTheme('system'))
})

it('opens links of the site and nothing else', async () => {
  await start('/calendar')
  await press()
  await emit('appUrlOpen', { url: 'https://dreamer.example/dream/7?from=share' })
  await waitFor(() => expect(exitDialog()).toBeNull())
  expect(location.pathname + location.search).toBe('/dream/7?from=share')
  await emit('appUrlOpen', { url: 'https://evil.example/settings' })
  expect(location.pathname).toBe('/dream/7')
})
