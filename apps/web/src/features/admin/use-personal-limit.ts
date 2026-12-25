import { isHandle, normalizeHandle, type ArtworkKind, type ArtworkLimit } from '@dreamer/core'
import { useState } from 'react'
import { isDomainError, NoticeError } from '../../shared/errors'
import { useAction } from '../../shared/use-action'
import { amountsOf, isFilled, noAmounts, readAmounts } from './amounts'
import { saveLimit } from './use-rate-limits'

export function usePersonalLimit(limit: ArtworkLimit | null, onSaved: () => void) {
  const [handle, setHandle] = useState(limit?.scope ?? '')
  const [type, setType] = useState<ArtworkKind>(limit?.type ?? 'comic')
  const [amounts, setAmounts] = useState(limit ? amountsOf(limit) : noAmounts)

  const { run, busy, error, clearError } = useAction(async () => {
    const scope = normalizeHandle(handle)
    const unknown = new NoticeError(`找不到 @${scope}`)
    if (!isHandle(scope)) throw unknown
    await saveLimit({ type, scope, ...readAmounts(amounts) }).catch((failure) => {
      throw isDomainError(failure, 'not-found') ? unknown : failure
    })
    onSaved()
  })

  return {
    handle,
    setHandle: (value: string) => {
      clearError()
      setHandle(value)
    },
    type,
    setType,
    amounts,
    setAmounts,
    canSave: handle.trim() !== '' && isFilled(amounts),
    save: run,
    busy,
    error,
  }
}
