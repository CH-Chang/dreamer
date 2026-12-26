import { create } from 'zustand'
import { sceneBus } from '../shared/scene/sceneBus'
import { prefersReducedMotion } from '../shared/ui/motion/useReducedMotionSafe'

export type Theme = 'light' | 'dark'
export type ThemeChoice = Theme | 'system'

interface ThemeState {
  choice: ThemeChoice
  theme: Theme
  isCinema: boolean
}

const KEY = 'dreamer_theme'
const root = document.documentElement
const lightSystem = window.matchMedia?.('(prefers-color-scheme: light)')

function savedChoice(): ThemeChoice {
  const choice = localStorage.getItem(KEY)
  return choice === 'light' || choice === 'dark' ? choice : 'system'
}

// public/theme.js has set the theme before the first paint.
export const useTheme = create<ThemeState>()(() => ({
  choice: savedChoice(),
  theme: root.dataset.theme === 'light' ? 'light' : 'dark',
  isCinema: false,
}))

function wantedTheme(): Theme {
  const { choice, isCinema } = useTheme.getState()
  if (isCinema) return 'dark'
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
  if (choice === 'system') localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, choice)
  useTheme.setState({ choice })
  fade()
}

// Full-screen pictures stay dark, as in a cinema.
export function setCinema(isCinema: boolean) {
  useTheme.setState({ isCinema })
  if (wantedTheme() !== useTheme.getState().theme) show()
}

lightSystem?.addEventListener('change', fade)
