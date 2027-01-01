import { registerPlugin } from '@capacitor/core'

interface SharedCredentials {
  server: string
  userId: string
  token: string
  issuedAt: number
}

interface DeviceSessionPlugin {
  read(): Promise<{ credentials?: SharedCredentials }>
  save(session: { server?: string; user: object; token?: string; signingKey: string }): Promise<{ isShared: boolean }>
  clear(): Promise<void>
  sign(options: { text: string }): Promise<{ signature: string }>
}

export const DeviceSession = registerPlugin<DeviceSessionPlugin>('DeviceSession')
