import { create } from 'zustand'
import { tryStorage } from '../../shared/storage'

export type KeepsakeChoice = 'on' | 'off'

const KEY = 'dreamer_keepsakes'

export const useKeepsakeChoice = create<{ choice: KeepsakeChoice }>()(() => ({
  choice: tryStorage(() => localStorage.getItem(KEY)) === 'off' ? 'off' : 'on',
}))

export function chooseKeepsakes(choice: KeepsakeChoice) {
  tryStorage(() => (choice === 'on' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, choice)))
  useKeepsakeChoice.setState({ choice })
}
