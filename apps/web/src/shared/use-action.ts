import { useRef, useState } from 'react'
import { messageOf } from './errors'

export function useAction<A extends unknown[], R>(action: (...args: A) => Promise<R>) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const running = useRef(false)

  const run = async (...args: A): Promise<R | undefined> => {
    if (running.current) return undefined
    running.current = true
    setBusy(true)
    setError(null)
    try {
      return await action(...args)
    } catch (failure) {
      setError(messageOf(failure))
      return undefined
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return { run, busy, error, clearError: () => setError(null) }
}
