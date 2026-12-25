import type { ModelKind } from '@dreamer/core'
import { useState } from 'react'
import { setResource, useResource } from '../../shared/resource'
import { useAction } from '../../shared/use-action'
import { gateway } from '../../stores/session'

const KEY = 'site-limits'

export function useSiteLimits() {
  const { data, error: loadError, reload } = useResource(KEY, () => gateway().rateLimits.listSite())
  const [edited, setEdited] = useState<Partial<Record<ModelKind, string>>>({})
  const [saved, setSaved] = useState(false)

  const rows = data?.map((usage) => ({ ...usage, amount: edited[usage.type] ?? String(usage.daily_limit) }))
  const changed = rows?.filter(({ amount, daily_limit }) => Number(amount) !== daily_limit) ?? []

  const { run, busy, error } = useAction(async () => {
    for (const { type, amount } of changed) setResource(KEY, await gateway().rateLimits.saveSite(type, Number(amount)))
    setEdited({})
    setSaved(true)
  })

  return {
    rows,
    loadError,
    reload,
    change: (type: ModelKind, amount: string) => {
      setSaved(false)
      setEdited((current) => ({ ...current, [type]: amount }))
    },
    canSave: changed.length > 0 && rows!.every(({ amount }) => amount !== ''),
    save: run,
    busy,
    saved,
    error,
  }
}
