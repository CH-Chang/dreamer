import { useSyncExternalStore } from 'react'

const query =
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null

export const prefersReducedMotion = () => query?.matches ?? false

function subscribe(onChange: () => void) {
  query?.addEventListener('change', onChange)
  return () => query?.removeEventListener('change', onChange)
}

export function useReducedMotionSafe() {
  return useSyncExternalStore(subscribe, prefersReducedMotion)
}
