import type { ModelKind } from '@dreamer/core'
import { useState } from 'react'
import { setResource, useResource } from '../../shared/resource'
import { useAction } from '../../shared/use-action'
import { gateway } from '../../stores/session'
import { amountsOf, isFilled, readAmounts, type Amounts } from './amounts'

const KEY = 'site-limits'

export function useSiteLimits() {
  const { data, error: loadError, reload } = useResource(KEY, () => gateway().rateLimits.listSite())
  const [edited, setEdited] = useState<Partial<Record<ModelKind, Amounts>>>({})
  const [saved, setSaved] = useState(false)

  const rows = data?.map((usage) => ({ ...usage, amounts: edited[usage.type] ?? amountsOf(usage) }))
  const changed =
    rows?.filter(({ amounts, daily_limit, monthly_limit }) => {
      const next = readAmounts(amounts)
      return next.daily_limit !== daily_limit || next.monthly_limit !== monthly_limit
    }) ?? []

  const { run, busy, error } = useAction(async () => {
    for (const { type, amounts } of changed) {
      setResource(KEY, await gateway().rateLimits.saveSite(type, readAmounts(amounts)))
    }
    setEdited({})
    setSaved(true)
  })

  return {
    rows,
    loadError,
    reload,
    change: (type: ModelKind, amounts: Amounts) => {
      setSaved(false)
      setEdited((current) => ({ ...current, [type]: amounts }))
    },
    canSave: changed.length > 0 && rows!.every(({ amounts }) => isFilled(amounts)),
    save: run,
    busy,
    saved,
    error,
  }
}
