import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { rememberShownDream } from '../public-dreams/shared-picture'
import { readAuthor, readKind, usePublicDreams } from '../public-dreams/use-public-dreams'
import { useFeedPager } from './use-feed-pager'

const LOAD_AHEAD = 3

export function useFeed(paused: boolean) {
  const navigate = useNavigate()
  const { state } = useLocation()
  const [params, setParams] = useSearchParams()
  const [startId] = useState(params.get('dream'))
  const kind = readKind(params)
  const dreams = usePublicDreams({ author: readAuthor(params), kind, keep: startId !== null })
  const { items, loading, error, ended, loadMore } = dreams
  const ids = useMemo(() => items.map(({ id }) => id), [items])

  // The address names the dream on screen, so coming back opens the feed there.
  const pager = useFeedPager({
    ids,
    startId,
    paused,
    onShow: (id) => {
      params.set('dream', id)
      setParams(params, { replace: true, state })
    },
  })
  const { index } = pager

  const needsMore = !loading && !error && !ended && index >= items.length - LOAD_AHEAD
  useEffect(() => {
    if (needsMore) loadMore()
  }, [needsMore, loadMore])

  const shownId = items[index]?.id
  useEffect(() => {
    if (shownId) rememberShownDream(shownId)
  }, [shownId])

  return {
    ...dreams,
    ...pager,
    kind,
    // Opened from a gallery rather than from the navigation.
    canClose: startId !== null,
    close: () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/explore')),
  }
}
