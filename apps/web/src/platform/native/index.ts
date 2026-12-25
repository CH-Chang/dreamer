import { lazy } from 'react'

declare global {
  interface Window {
    Capacitor?: { isNativePlatform?(): boolean; getPlatform?(): string }
  }
}

export const isNative = window.Capacitor?.isNativePlatform?.() ?? false
export const isAndroid = isNative && window.Capacitor?.getPlatform?.() === 'android'

export const NativeApp = isNative ? lazy(() => import('./NativeApp')) : null

export { useBackLayer } from './back-layers'

export function tapFeedback() {
  if (!isNative || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  void import('@capacitor/haptics')
    .then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light }))
    .catch(() => undefined)
}
