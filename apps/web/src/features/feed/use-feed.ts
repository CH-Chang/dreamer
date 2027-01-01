import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { adSource, allowsAds, weaveAds } from '../ads/ads'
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
  const author = readAuthor(params)
  const dreams = usePublicDreams({ author, kind, keep: startId !== null })
  const { items, loading, error, ended, loadMore } = dreams
  const slides = useMemo(() => (allowsAds(author) ? weaveAds(items, 'feed', adSource.feed) : items), [items, author])
  const ids = useMemo(() => slides.map(({ id }) => id), [slides])

  // The address names the dream on screen, so coming back opens the feed there.
  const pager = useFeedPager({
    ids,
    startId,
    paused,
    onShow: (id) => {
      if (!items.some((dream) => dream.id === id)) return
      params.set('dream', id)
      setParams(params, { replace: true, state })
    },
  })
  const { index } = pager

  const needsMore = !loading && !error && !ended && index >= slides.length - LOAD_AHEAD
  useEffect(() => {
    if (needsMore) loadMore()
  }, [needsMore, loadMore])

  const shown = slides[index]
  const shownId = shown && !('ad' in shown) ? shown.id : undefined
  useEffect(() => {
    if (shownId) rememberShownDream(shownId)
  }, [shownId])

  return {
    ...dreams,
    ...pager,
    slides,
    kind,
    // Opened from a gallery rather than from the navigation.
    canClose: startId !== null,
    close: () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/explore')),
  }
}
