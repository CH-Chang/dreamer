import { create } from 'zustand'
import { hasReason } from '../../shared/errors'
import { onAccountChange } from '../../stores/session'

interface Question {
  answer: (confirmation: string | null) => void
}

// Lives only in memory, and leaving the page keeps codes that are not saved yet.
export const useSecurityStore = create<{ question: Question | null; codes: string[] | null }>()(() => ({
  question: null,
  codes: null,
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

export const showCodes = (codes: string[] | null) => {
  if (codes) useSecurityStore.setState({ codes })
}

export const forgetCodes = () => useSecurityStore.setState({ codes: null })

onAccountChange(() => {
  useSecurityStore.getState().question?.answer(null)
  confirmation = null
  forgetCodes()
})
