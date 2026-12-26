import type { Language, SecondStepRequest, User } from '@dreamer/core'
import { useRef, useState } from 'react'
import {
  finishSecondStep,
  startPasskeySession,
  startServerSession,
  type SecondStepAnswer,
} from '../../app/server-gateway'
import { signOut } from '../../app/sign-out'
import type { PasskeyAnswer } from '../../platform/passkeys'
import { asksForConsent, isDomainError, SecondStepError } from '../../shared/errors'
import { useAction } from '../../shared/use-action'
import { useSession } from '../../stores/session'
import type { SignInIdentity } from './sign-in-providers'

export interface Registration {
  handle: string
  language: Language
}

const refusals: Record<string, string> = {
  ticket_expired: '登入已逾時，請重新登入',
  too_many_tries: '試了太多次。請晚點再登入，或使用通行密鑰。',
}

type Credential = SignInIdentity & { provider: string }

export function useSignIn() {
  const [pending, setPending] = useState<{ credential: Credential; isNew: boolean } | null>(null)
  const [secondStep, setSecondStep] = useState<SecondStepRequest | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const answering = useRef(false)

  async function enter(starting: Promise<User>) {
    setNotice(null)
    try {
      useSession.getState().open(await starting)
    } catch (error) {
      if (!(error instanceof SecondStepError)) throw error
      setPending(null)
      setSecondStep(error.request)
    }
  }

  const signIn = useAction(async (credential: Credential) => {
    try {
      await enter(startServerSession(credential))
    } catch (error) {
      if (!asksForConsent(error)) throw error
      setPending({ credential, isNew: error.reason === 'needs_terms' })
    }
  })

  const accept = useAction((registration?: Registration) =>
    enter(startServerSession({ ...pending!.credential, ...registration, acceptedTerms: true })),
  )

  async function answer(ticket: string, given: SecondStepAnswer) {
    answering.current = true
    try {
      await enter(finishSecondStep(ticket, given))
    } catch (error) {
      const refusal = isDomainError(error, 'unauthenticated', 'quota') && refusals[error.reason ?? '']
      if (!refusal) throw error
      setSecondStep(null)
      setNotice(refusal)
    } finally {
      answering.current = false
    }
  }

  return {
    signIn,
    accept,
    answer,
    enterWithPasskey: (passkey: PasskeyAnswer) => enter(startPasskeySession(passkey)),
    pending,
    secondStep,
    notice,
    decline: () => {
      if (accept.busy || answering.current) return
      setPending(null)
      setSecondStep(null)
      accept.clearError()
      void signOut()
    },
  }
}
