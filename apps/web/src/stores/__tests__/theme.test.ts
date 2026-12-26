import { beforeEach, expect, it, vi } from 'vitest'

const root = document.documentElement
let isLight = false
let systemChanged = () => {}

async function start() {
  vi.resetModules()
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query.includes('light') && isLight
    },
    addEventListener: (_type: string, listener: () => void) => {
      if (query.includes('light')) systemChanged = listener
    },
  }))
  return import('../theme')
}

beforeEach(() => {
  localStorage.clear()
  isLight = false
  root.dataset.theme = 'dark'
})

it('follows the system until a theme is chosen', async () => {
  const { chooseTheme, useTheme } = await start()
  isLight = true
  systemChanged()
  expect(root.dataset.theme).toBe('light')
  chooseTheme('dark')
  expect(useTheme.getState()).toMatchObject({ choice: 'dark', theme: 'dark' })
  systemChanged()
  expect(root.dataset.theme).toBe('dark')
  chooseTheme('system')
  expect(root.dataset.theme).toBe('light')
})

it('keeps the choice on the device', async () => {
  const { chooseTheme } = await start()
  chooseTheme('light')
  expect((await start()).useTheme.getState()).toMatchObject({ choice: 'light', theme: 'light' })
})

it('works while the browser blocks storage', async () => {
  const blocked = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('blocked', 'SecurityError')
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked.getMockImplementation() as never)
  const { chooseTheme, useTheme } = await start()
  chooseTheme('light')
  expect(useTheme.getState()).toMatchObject({ choice: 'light', theme: 'light' })
  vi.restoreAllMocks()
})
