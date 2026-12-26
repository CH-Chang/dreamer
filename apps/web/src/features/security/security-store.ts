import { DomainError } from '@dreamer/core'
import { create } from 'zustand'
import { hasReason } from '../../shared/errors'
import { tryStorage } from '../../shared/storage'
import { onAccountChange, viewerId } from '../../stores/session'

interface Question {
  answer: (confirmation: string | null) => void
}

interface SecurityState {
  question: Question | null
  codes: string[] | null
  // New codes were made, or may have been, and this person has not seen them.
  unseen: boolean
}

const UNSEEN = 'dreamer_codes_unseen'

const isUnseen = () => {
  const id = viewerId()
  return id !== null && tryStorage(() => sessionStorage.getItem(UNSEEN)) === id
}

function markUnseen(unseen: boolean) {
  tryStorage(() => (unseen ? sessionStorage.setItem(UNSEEN, viewerId()!) : sessionStorage.removeItem(UNSEEN)))
}

// Confirmations and codes live only in memory, and leaving the page keeps codes that are not saved yet.
export const useSecurityStore = create<SecurityState>()(() => ({
  question: null,
  codes: null,
  unseen: isUnseen(),
}))

let confirmation: string | null = null

const ask = () =>
  new Promise<string | null>((resolve) => {
    useSecurityStore.getState().question?.answer(null)
    const question: Question = {
      answer: (given) => {
        if (useSecurityStore.getState().question !== question) return
        confirmation = given
        useSecurityStore.setState({ question: null })
        resolve(given)
      },
    }
    useSecurityStore.setState({ question })
  })

// Resolves with undefined when the person does not confirm.
export async function withConfirmation<T>(change: (confirmation: string) => Promise<T>): Promise<T | undefined> {
  if (confirmation) {
    try {
      return await change(confirmation)
    } catch (error) {
      if (!hasReason(error, 'needs_confirmation')) throw error
      confirmation = null
    }
  }
  const given = await ask()
  return given ? change(given) : undefined
}

// The mark is set first, so neither a lost answer nor a reload hides that new codes exist.
export async function expectCodes<T extends { recoveryCodes: string[] | null }>(ask: () => Promise<T>): Promise<T> {
  const before = isUnseen()
  markUnseen(true)
  try {
    const answer = await ask()
    if (!answer.recoveryCodes) markUnseen(before)
    return answer
  } catch (error) {
    if (error instanceof DomainError) markUnseen(before)
    else useSecurityStore.setState({ unseen: true })
    throw error
  }
}

export const showCodes = (codes: string[] | null) => {
  if (codes) useSecurityStore.setState({ codes })
}

export function forgetCodes() {
  markUnseen(false)
  useSecurityStore.setState({ codes: null, unseen: false })
}

onAccountChange(() => {
  useSecurityStore.getState().question?.answer(null)
  confirmation = null
  useSecurityStore.setState({ codes: null, unseen: isUnseen() })
})
