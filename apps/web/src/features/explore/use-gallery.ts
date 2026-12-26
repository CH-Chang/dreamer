import { useCallback, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useInView } from '../../shared/use-in-view'
import { FOLLOWING, type MediaKind } from '../public-dreams/public-dreams'
import { readKind, usePublicDreams } from '../public-dreams/use-public-dreams'

export function useGallery(author: string) {
  const [params, setParams] = useSearchParams()
  const kind = readKind(params)
  const dreams = usePublicDreams({ author, kind })
  const { items, loading, error, ended, loadMore } = dreams
  const end = useInView('1200px 0px')
  const needsMore = end.inView && !loading && !error && !ended

  useEffect(() => {
    if (needsMore) loadMore()
  }, [needsMore, loadMore, items.length])

  const addressOf = useCallback(
    (dreamId: string) =>
      `/feed?${new URLSearchParams({ dream: dreamId, ...(author === FOLLOWING ? { following: '1' } : author && { author }), ...(kind && { kind }) })}`,
    [author, kind],
  )

  return {
    ...dreams,
    kind,
    endRef: end.ref,
    setKind(value: MediaKind | undefined) {
      if (value) params.set('kind', value)
      else params.delete('kind')
      setParams(params, { replace: true })
    },
    addressOf,
  }
}
