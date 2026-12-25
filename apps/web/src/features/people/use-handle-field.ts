import { isHandle, normalizeHandle } from '@dreamer/core'
import { useEffect, useState } from 'react'
import { messageOf } from '../../shared/errors'
import { gateway } from '../../stores/session'

const TYPING_PAUSE_MS = 300

type Availability = 'current' | 'checking' | 'free' | 'taken' | 'invalid'

export function useHandleField(initial: () => string, owned?: string) {
  const [value, setValue] = useState(initial)
  const [answer, setAnswer] = useState<{ handle: string; free: boolean; error: string | null } | null>(null)
  const handle = normalizeHandle(value)
  const isValid = isHandle(handle)
  const needsCheck = isValid && handle !== owned

  useEffect(() => {
    if (!needsCheck) return
    let cancelled = false
    const settle = (free: boolean, error: string | null) => {
      if (!cancelled) setAnswer({ handle, free, error })
    }
    const timer = setTimeout(() => {
      gateway()
        .users.isHandleFree(handle)
        .then(
          (free) => settle(free, null),
          (error) => settle(false, messageOf(error)),
        )
    }, TYPING_PAUSE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [handle, needsCheck])

  const current = answer?.handle === handle ? answer : null
  const readAvailability = (): Availability => {
    if (!isValid) return 'invalid'
    if (!needsCheck) return 'current'
    if (!current) return 'checking'
    return current.free ? 'free' : 'taken'
  }
  const availability = readAvailability()

  return { value, setValue, handle, availability, error: current?.error ?? null }
}

export type HandleFieldState = ReturnType<typeof useHandleField>
