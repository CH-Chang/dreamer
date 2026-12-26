import { create } from 'zustand'
import { tryStorage } from '../../storage'
import { prefersReducedMotion, useReducedMotionSafe } from './useReducedMotionSafe'

export type MotionChoice = 'auto' | 'full' | 'reduced'

interface MotionState {
  choice: MotionChoice
  isSlow: boolean
}

const KEY = 'dreamer_motion'

function savedChoice(): MotionChoice {
  const choice = tryStorage(() => localStorage.getItem(KEY))
  return choice === 'full' || choice === 'reduced' ? choice : 'auto'
}

export const useMotion = create<MotionState>()(() => ({ choice: savedChoice(), isSlow: false }))

const isReduced = ({ choice, isSlow }: MotionState) => choice === 'reduced' || (choice === 'auto' && isSlow)

const mark = (state: MotionState) => {
  document.documentElement.toggleAttribute('data-still', isReduced(state))
}
mark(useMotion.getState())
useMotion.subscribe(mark)

export function chooseMotion(choice: MotionChoice) {
  tryStorage(() => (choice === 'auto' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, choice)))
  useMotion.setState({ choice })
}

// Lasts until the page is loaded again.
export function reportSlowDrawing() {
  if (!useMotion.getState().isSlow) useMotion.setState({ isSlow: true })
}

// Calm stops what moves by itself. Answers to the user stay, unless the system asks for less motion.
export const isCalm = () => prefersReducedMotion() || isReduced(useMotion.getState())

export function useCalm() {
  const isAsked = useReducedMotionSafe()
  return useMotion(isReduced) || isAsked
}
