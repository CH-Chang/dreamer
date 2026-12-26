import { registerPlugin } from '@capacitor/core'

interface ScreenshotsPlugin {
  read(): Promise<{ blocked: boolean }>
  block(options: { blocked: boolean }): Promise<void>
}

export const Screenshots = registerPlugin<ScreenshotsPlugin>('Screenshots')
