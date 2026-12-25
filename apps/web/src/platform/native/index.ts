import { lazy } from 'react'

declare global {
  interface Window {
    Capacitor?: { isNativePlatform?(): boolean }
  }
}

export const isNative = window.Capacitor?.isNativePlatform?.() ?? false

export const NativeApp = isNative ? lazy(() => import('./NativeApp')) : null

export { useBackLayer } from './back-layers'

export function tapFeedback() {
  if (!isNative || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  void import('@capacitor/haptics')
    .then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light }))
    .catch(() => undefined)
}
