import { registerPlugin } from '@capacitor/core'
import type { PasskeyAnswer, PasskeyCreation, PasskeyRequest, CreatedPasskey } from '../passkeys'

interface PasskeysPlugin {
  isAvailable(): Promise<{ available: boolean }>
  create(input: { options: PasskeyCreation }): Promise<{ passkey: CreatedPasskey }>
  get(input: { options: PasskeyRequest }): Promise<{ passkey: PasskeyAnswer }>
}

export const Passkeys = registerPlugin<PasskeysPlugin>('Passkeys')
