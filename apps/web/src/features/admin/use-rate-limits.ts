import { DEFAULT_LIMITS, type ArtworkLimit, type RateLimitInput } from '@dreamer/core'
import { changeResource, refreshResources, useResource } from '../../shared/resource'
import { useAction } from '../../shared/use-action'
import { gateway } from '../../stores/session'
import { kindChoices } from './kinds'

const KEY = 'rate-limits'
const SYSTEM = 'system'

export async function saveLimit(input: RateLimitInput) {
  const limit = await gateway().rateLimits.save(input)
  changeResource<ArtworkLimit[]>(KEY, (limits) => [...limits.filter(({ id }) => id !== limit.id), limit])
  refreshResources('usage/')
}

export function useRateLimits() {
  const { data, ...resource } = useResource(KEY, () => gateway().rateLimits.list())

  const remove = useAction(async (id: string) => {
    await gateway().rateLimits.delete(id)
    changeResource<ArtworkLimit[]>(KEY, (limits) => limits.filter((limit) => limit.id !== id))
    refreshResources('usage/')
    return true
  })

  return {
    ...resource,
    loaded: data !== undefined,
    defaults: kindChoices.map(
      ({ value: type }): RateLimitInput =>
        data?.find((limit) => limit.scope === SYSTEM && limit.type === type) ?? {
          type,
          scope: SYSTEM,
          ...DEFAULT_LIMITS[type],
        },
    ),
    personal: data?.filter(({ scope }) => scope !== SYSTEM) ?? [],
    remove,
  }
}
