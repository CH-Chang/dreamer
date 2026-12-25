import { useSyncExternalStore } from 'react'

const subscribe = (onChange: () => void) => {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

const readColumns = () => {
  const width = window.innerWidth
  if (width >= 1600) return 6
  if (width >= 1100) return 5
  return width >= 768 ? 4 : 3
}

export const useColumns = () => useSyncExternalStore(subscribe, readColumns)
