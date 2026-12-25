import type { Language } from '@dreamer/core'
import { useState } from 'react'
import { startServerSession } from '../../app/server-gateway'
import { signOut } from '../../app/sign-out'
import { asksForConsent } from '../../shared/errors'
import { useAction } from '../../shared/use-action'
import { useSession } from '../../stores/session'
import type { SignInIdentity } from './sign-in-providers'

export interface Registration {
  handle: string
  language: Language
}

type Credential = SignInIdentity & { provider: string }

export function useSignIn() {
  const [pending, setPending] = useState<{ credential: Credential; isNew: boolean } | null>(null)

  const signIn = useAction(async (credential: Credential) => {
    try {
      useSession.getState().open(await startServerSession(credential))
    } catch (error) {
      if (!asksForConsent(error)) throw error
      setPending({ credential, isNew: error.reason === 'needs_terms' })
    }
  })

  const accept = useAction(async (registration?: Registration) => {
    useSession.getState().open(await startServerSession({ ...pending!.credential, ...registration, acceptedTerms: true }))
  })

  return {
    signIn,
    accept,
    pending,
    decline: () => {
      if (accept.busy) return
      setPending(null)
      accept.clearError()
      void signOut()
    },
  }
}
