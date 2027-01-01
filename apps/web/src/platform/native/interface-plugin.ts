import { registerPlugin } from '@capacitor/core'

export const Interface = registerPlugin<{ openNative(): Promise<void> }>('Interface')
