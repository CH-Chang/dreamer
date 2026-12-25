import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { hasOwnAi } from './ai-key'
import { useSession } from './session'

export type AiPath = 'choose' | 'key' | 'project'

interface AiGuide {
  isOpen: boolean
  path: AiPath
  project: string
  open: (path?: AiPath) => void
  go: (path: AiPath) => void
  finish: () => void
}

// The place in the guide survives a visit to Google, even when the app is unloaded meanwhile. The key is never part of it.
export const useAiGuide = create<AiGuide>()(
  persist(
    (set): AiGuide => ({
      isOpen: false,
      path: 'choose',
      project: '',
      open: (path) => set(path ? { isOpen: true, path } : { isOpen: true }),
      go: (path) => set({ path }),
      finish: () => set({ isOpen: false, path: 'choose', project: '' }),
    }),
    { name: 'dreamer_ai_guide', partialize: ({ path, project }) => ({ path, project }) },
  ),
)

export function needsAiGuide(): boolean {
  if (useSession.getState().user?.ai_mode !== 'custom' || hasOwnAi()) return false
  useAiGuide.getState().open()
  return true
}
