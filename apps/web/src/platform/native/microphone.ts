import type { PermissionState } from '@capacitor/core'
import { create } from 'zustand'
import { isNative } from '.'

interface MicrophoneState {
  available: boolean | null
  permission: PermissionState | null
  introduced: boolean
}

const INTRODUCED = 'dreamer_microphone_introduced'

export const useMicrophone = create<MicrophoneState>()(() => ({
  available: null,
  permission: null,
  introduced: !isNative || localStorage.getItem(INTRODUCED) !== null,
}))

export const needsIntroduction = ({ introduced, available, permission }: MicrophoneState) =>
  !introduced && available !== false && permission !== 'granted'

export function finishIntroduction() {
  localStorage.setItem(INTRODUCED, 'true')
  useMicrophone.setState({ introduced: true })
}

async function refreshMicrophone() {
  try {
    const { Speech } = await import('./speech-plugin')
    const [{ available }, { microphone }] = await Promise.all([Speech.isAvailable(), Speech.checkPermissions()])
    useMicrophone.setState({ available, permission: microphone })
  } catch {
    useMicrophone.setState({ available: false })
  }
}

export async function requestMicrophone(): Promise<boolean> {
  const { Speech } = await import('./speech-plugin')
  const { microphone } = await Speech.requestPermissions()
  useMicrophone.setState({ permission: microphone })
  return microphone === 'granted'
}

export const openMicrophoneSettings = async () => (await import('./speech-plugin')).Speech.openSettings()

if (isNative) {
  void refreshMicrophone()
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void refreshMicrophone()
  })
}
