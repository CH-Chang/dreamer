import { useEffect, useEffectEvent, useState } from 'react'
import { prepareGoogle } from '../../app/google-access'
import { fetchSignInNonce } from '../../app/server-gateway'
import { messageOf } from '../../shared/errors'
import { useTheme } from '../../stores/theme'
import type { SignInIdentity } from './sign-in-providers'

// A nonce lasts 30 minutes, and Google may take a while to answer.
const RENEW_MS = 15 * 60_000
const LEAST_WIDTH = 200
const MOST_WIDTH = 400

export function useGoogleButton(onIdentity: (identity: SignInIdentity) => void) {
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{ ready: boolean; error: string | null }>({ ready: false, error: null })
  const theme = useTheme((state) => state.theme)
  const receive = useEffectEvent(onIdentity)

  useEffect(() => {
    if (!host) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    setState({ ready: false, error: null })

    async function show(element: HTMLElement) {
      clearTimeout(timer)
      try {
        const [{ google, clientId }, { nonce, bound }] = await Promise.all([prepareGoogle(), fetchSignInNonce()])
        if (cancelled) return
        google!.id.initialize({
          client_id: clientId,
          nonce: bound,
          callback: ({ credential }) => {
            receive({ credential, nonce })
            void show(element)
          },
        })
        google!.id.renderButton(element, {
          type: 'standard',
          theme: theme === 'light' ? 'filled_black' : 'outline',
          size: 'large',
          shape: 'rectangular',
          text: 'signin_with',
          locale: 'zh_TW',
          width: String(Math.min(element.clientWidth || LEAST_WIDTH, MOST_WIDTH)),
        })
        setState({ ready: true, error: null })
        timer = setTimeout(show, RENEW_MS, element)
      } catch (error) {
        if (!cancelled) setState({ ready: false, error: messageOf(error) })
      }
    }

    void show(host)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [host, attempt, theme])

  return { buttonRef: setHost, ...state, retry: () => setAttempt((count) => count + 1) }
}
