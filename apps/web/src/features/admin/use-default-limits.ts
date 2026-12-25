import type { ArtworkKind, RateLimitInput } from '@dreamer/core'
import { useState } from 'react'
import { useAction } from '../../shared/use-action'
import { amountsOf, isFilled, readAmounts, type Amounts } from './amounts'
import { saveLimit } from './use-rate-limits'

export function useDefaultLimits(defaults: RateLimitInput[]) {
  const [edited, setEdited] = useState<Partial<Record<ArtworkKind, Amounts>>>({})
  const [saved, setSaved] = useState(false)

  const rows = defaults.map((limit) => ({ limit, amounts: edited[limit.type] ?? amountsOf(limit) }))
  const changed = rows.filter(({ limit, amounts }) => {
    const { daily_limit, monthly_limit } = readAmounts(amounts)
    return daily_limit !== limit.daily_limit || monthly_limit !== limit.monthly_limit
  })

  const { run, busy, error } = useAction(async () => {
    for (const { limit, amounts } of changed) {
      await saveLimit({ type: limit.type, scope: limit.scope, ...readAmounts(amounts) })
    }
    setEdited({})
    setSaved(true)
  })

  return {
    rows,
    change: (type: ArtworkKind, amounts: Amounts) => {
      setSaved(false)
      setEdited((current) => ({ ...current, [type]: amounts }))
    },
    canSave: changed.length > 0 && rows.every(({ amounts }) => isFilled(amounts)),
    save: run,
    busy,
    saved,
    error,
  }
}
