import { create } from 'zustand'
import { tryStorage } from '../shared/storage'
import { sceneBus } from '../shared/scene/sceneBus'
import { prefersReducedMotion } from '../shared/ui/motion/useReducedMotionSafe'

export type Theme = 'light' | 'dark'
export type ThemeChoice = Theme | 'system'

interface ThemeState {
  choice: ThemeChoice
  theme: Theme
}

const KEY = 'dreamer_theme'
const root = document.documentElement
const lightSystem = window.matchMedia?.('(prefers-color-scheme: light)')

function savedChoice(): ThemeChoice {
  const choice = tryStorage(() => localStorage.getItem(KEY))
  return choice === 'light' || choice === 'dark' ? choice : 'system'
}

// public/theme.js has set the theme before the first paint.
export const useTheme = create<ThemeState>()(() => ({
  choice: savedChoice(),
  theme: root.dataset.theme === 'light' ? 'light' : 'dark',
}))

function wantedTheme(): Theme {
  const { choice } = useTheme.getState()
  if (choice !== 'system') return choice
  return lightSystem?.matches ? 'light' : 'dark'
}

function show() {
  const theme = wantedTheme()
  root.dataset.theme = theme
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).backgroundColor)
  sceneBus.changeTheme()
  useTheme.setState({ theme })
}

function fade() {
  if (wantedTheme() === useTheme.getState().theme) return
  if (document.hidden || prefersReducedMotion() || !('startViewTransition' in document)) return show()
  document.startViewTransition(show).ready.catch(() => undefined)
}

export function chooseTheme(choice: ThemeChoice) {
  tryStorage(() => (choice === 'system' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, choice)))
  useTheme.setState({ choice })
  fade()
}

lightSystem?.addEventListener('change', fade)
