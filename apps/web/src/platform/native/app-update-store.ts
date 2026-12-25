import { App } from '@capacitor/app'
import { create } from 'zustand'
import { checkForUpdate, type ReleaseUpdate } from './app-update'
import { AppUpdater } from './app-updater-plugin'

export type UpdatePhase = 'idle' | 'checking' | 'available' | 'downloading' | 'permission' | 'ready' | 'error'
export type CheckResult = 'up-to-date' | 'failed' | null

interface AppUpdateState {
  currentVersion: string | null
  update: ReleaseUpdate | null
  phase: UpdatePhase
  result: CheckResult
  loadVersion: () => Promise<string | null>
  check: (options?: { manual?: boolean; signal?: AbortSignal }) => Promise<void>
  setPhase: (phase: UpdatePhase) => void
  dismiss: () => void
}

const isBusyPhase = (phase: UpdatePhase) => phase === 'downloading' || phase === 'permission' || phase === 'ready'

let activeCheckId = 0

export const useAppUpdate = create<AppUpdateState>()((set, get) => ({
  currentVersion: null,
  update: null,
  phase: 'idle',
  result: null,
  loadVersion: async () => {
    const existing = get().currentVersion
    if (existing) return existing
    try {
      const info = await App.getInfo()
      set({ currentVersion: info.version })
      return info.version
    } catch {
      return null
    }
  },
  check: async ({ manual = false, signal } = {}) => {
    const initial = get().phase
    if (isBusyPhase(initial) || (manual && initial === 'checking')) return
    const id = ++activeCheckId
    if (manual) set({ phase: 'checking', result: null })
    const version = await get().loadVersion()
    if (id !== activeCheckId || signal?.aborted) return
    if (!version) {
      if (manual && !isBusyPhase(get().phase)) set({ phase: 'idle', result: 'failed' })
      return
    }
    const found = await checkForUpdate(version, signal)
    if (id !== activeCheckId || signal?.aborted || isBusyPhase(get().phase)) return
    if (found.status === 'update') {
      set({ update: found.update, phase: 'available', result: null })
      return
    }
    if (found.status === 'up-to-date') {
      void AppUpdater.cleanup().catch(() => undefined)
      set((state) => ({
        update: null,
        phase: state.phase === 'checking' ? 'idle' : state.phase,
        result: 'up-to-date',
      }))
      return
    }
    set((state) => ({
      phase: state.phase === 'checking' ? 'idle' : state.phase,
      result: manual ? 'failed' : state.result,
    }))
  },
  setPhase: (phase) => set({ phase }),
  dismiss: () => {
    if (get().phase === 'downloading') return
    set({ phase: 'idle' })
  },
}))
