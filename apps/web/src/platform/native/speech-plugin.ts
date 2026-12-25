import { registerPlugin, type PermissionState, type PluginListenerHandle } from '@capacitor/core'

interface MicrophoneStatus {
  microphone: PermissionState
}

export interface SpeechResult {
  session: number
  text: string
  isFinal: boolean
}

export interface SpeechEnd {
  session: number
  error?: string
}

interface SpeechPlugin {
  isAvailable(): Promise<{ available: boolean }>
  checkPermissions(): Promise<MicrophoneStatus>
  requestPermissions(): Promise<MicrophoneStatus>
  openSettings(): Promise<void>
  start(options: { session: number; language: string }): Promise<void>
  stop(): Promise<void>
  addListener(event: 'result', listener: (result: SpeechResult) => void): Promise<PluginListenerHandle>
  addListener(event: 'end', listener: (end: SpeechEnd) => void): Promise<PluginListenerHandle>
}

export const Speech = registerPlugin<SpeechPlugin>('Speech')
