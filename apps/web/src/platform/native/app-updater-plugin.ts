import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'

export interface DownloadProgress {
  progress: number
}

interface AppUpdaterPlugin {
  download(options: { url: string }): Promise<void>
  canInstall(): Promise<{ allowed: boolean }>
  openInstallSettings(): Promise<void>
  install(): Promise<void>
  cleanup(): Promise<void>
  addListener(event: 'progress', listener: (event: DownloadProgress) => void): Promise<PluginListenerHandle>
}

export const AppUpdater = registerPlugin<AppUpdaterPlugin>('AppUpdater')
