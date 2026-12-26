import type { Page } from '@dreamer/core'
import { changeResource, useResource } from '../../shared/resource'
import { useAction } from '../../shared/use-action'

export function usePages<T>(key: string, load: (cursor?: string) => Promise<Page<T>>) {
  const { data, error, reload } = useResource(key, () => load())
  const more = useAction(async (cursor: string) => {
    const next = await load(cursor)
    changeResource<Page<T>>(key, (page) =>
      page.nextCursor === cursor ? { ...next, items: [...page.items, ...next.items] } : page,
    )
  })

  return { items: data?.items, nextCursor: data?.nextCursor, error, reload, more }
}

export type Pages<T> = ReturnType<typeof usePages<T>>
