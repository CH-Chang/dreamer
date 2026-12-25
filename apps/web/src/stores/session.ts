import { createGateway, type Gateway, type User } from '@dreamer/core'
import { create } from 'zustand'

export interface SessionState {
  status: 'restoring' | 'signed-in' | 'signed-out'
  user: User | null
  gateway: Gateway
  expired: boolean
  open: (user: User, gateway?: Gateway) => void
  close: (expired?: boolean) => void
  patchUser: (fields: Partial<User>) => void
}

const disconnected = createGateway(async () => {
  throw new Error('The gateway is not connected')
})

export const useSession = create<SessionState>()((set) => ({
  status: 'restoring',
  user: null,
  gateway: disconnected,
  expired: false,
  open: (user, gateway) => set({ status: 'signed-in', user, expired: false, ...(gateway && { gateway }) }),
  close: (expired = false) => set({ status: 'signed-out', user: null, expired }),
  patchUser: (fields) => set(({ user }) => (user ? { user: { ...user, ...fields } } : {})),
}))

export const gateway = () => useSession.getState().gateway

export const viewerId = () => useSession.getState().user?.id ?? null

export const onAccountChange = (listener: () => void) =>
  useSession.subscribe((state, previous) => {
    if (state.user?.id !== previous.user?.id) listener()
  })
