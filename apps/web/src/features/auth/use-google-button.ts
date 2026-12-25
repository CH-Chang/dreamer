import { useEffect, useEffectEvent, useState } from 'react'
import { prepareGoogle } from '../../app/google-access'
import { messageOf } from '../../shared/errors'
import type { SignInIdentity } from './sign-in-providers'

export function useGoogleButton(onIdentity: (identity: SignInIdentity) => void) {
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{ ready: boolean; error: string | null }>({ ready: false, error: null })
  const receive = useEffectEvent(onIdentity)

  useEffect(() => {
    if (!host) return
    let cancelled = false
    setState({ ready: false, error: null })
    prepareGoogle().then(
      ({ google, clientId }) => {
        if (cancelled) return
        google!.id.initialize({ client_id: clientId, callback: ({ credential }) => receive({ credential }) })
        google!.id.renderButton(host, {
          type: 'standard',
          theme: 'filled_black',
          size: 'large',
          shape: 'rectangular',
          text: 'signin_with',
          locale: 'zh_TW',
          width: '280',
        })
        setState({ ready: true, error: null })
      },
      (error) => {
        if (!cancelled) setState({ ready: false, error: messageOf(error) })
      },
    )
    return () => {
      cancelled = true
    }
  }, [host, attempt])

  return { buttonRef: setHost, ...state, retry: () => setAttempt((count) => count + 1) }
}
