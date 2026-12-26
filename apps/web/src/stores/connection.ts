import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { isStandalone } from '../platform/runtime'

export type ConnectionMode = 'server' | 'drive'
export type DriveProblem = 'access' | 'missing'

interface ConnectionState {
  mode: ConnectionMode | null
  serverUrl: string
  driveOpened: boolean
  driveProblem: DriveProblem | null
  aiOffered: boolean
  connectServer: (serverUrl: string) => void
  connectDrive: () => void
  disconnect: () => void
}

export const useConnection = create<ConnectionState>()(
  persist(
    (set): ConnectionState => ({
      mode: isStandalone ? null : 'server',
      serverUrl: (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, ''),
      driveOpened: false,
      driveProblem: null,
      aiOffered: false,
      connectServer: (serverUrl) => set({ mode: 'server', serverUrl }),
      connectDrive: () => set({ mode: 'drive' }),
      disconnect: () => set({ mode: null, driveOpened: false, driveProblem: null, aiOffered: false }),
    }),
    {
      name: 'dreamer_connection',
      partialize: ({ mode, serverUrl, driveOpened, aiOffered }) => ({ mode, serverUrl, driveOpened, aiOffered }),
      skipHydration: !isStandalone,
    },
  ),
)

export interface Capabilities {
  community: boolean
  social: boolean
  comments: boolean
  sharing: boolean
  handles: boolean
  visibility: boolean
  quotas: boolean
  admin: boolean
  systemAi: boolean
}

const all: Capabilities = {
  community: true,
  social: true,
  comments: true,
  sharing: true,
  handles: true,
  visibility: true,
  quotas: true,
  admin: true,
  systemAi: true,
}

const none: Capabilities = {
  community: false,
  social: false,
  comments: false,
  sharing: false,
  handles: false,
  visibility: false,
  quotas: false,
  admin: false,
  systemAi: false,
}

const capabilities: Record<ConnectionMode, Capabilities> = { server: all, drive: none }

export const useCapabilities = () => useConnection(({ mode }) => capabilities[mode ?? 'server'])
