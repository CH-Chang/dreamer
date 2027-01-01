import { useEffect, useMemo, type ReactNode } from 'react'
import { LoadError } from '../../shared/ui/Notice'
import { adSource, allowsAds, weaveAds } from '../ads/ads'
import { coverOf } from '../public-dreams/public-dreams'
import { kinds } from '../public-dreams/use-public-dreams'
import { FilterChips } from './FilterChips'
import { TileGrid } from './TileGrid'
import { useGallery } from './use-gallery'

interface Props {
  author?: string
  filters?: ReactNode
  empty: ReactNode
}

export function Gallery({ author = '', filters, empty }: Props) {
  const { items, kind, setKind, addressOf, endRef, loading, error, ended, loadMore } = useGallery(author)
  const isWaiting = !items.length && !ended && !error
  const tiles = useMemo(
    () => {
      const dreams = items.map((item) => ({ ...item, cover: coverOf(item, kind), to: addressOf(item.id) }))
      return allowsAds(author) ? weaveAds(dreams, 'explore', adSource.explore) : dreams
    },
    [items, kind, addressOf, author],
  )

  // The feed has to be ready when a picture grows into it.
  useEffect(() => {
    import('../feed/FeedPage').catch(() => undefined)
  }, [])

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <FilterChips value={kind} options={kinds} onChange={setKind} />
        {filters}
      </div>
      <TileGrid label="公開的夢" placeKey={`gallery ${author}`} tiles={isWaiting ? undefined : tiles} />
      <div ref={endRef} role="status" className="tile-tail">
        {loading && (
          <>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path pathLength="1" d="M12 2a10 10 0 1 1 -.1 0M5 15l7 -9l6 10l-13 -5h14" />
            </svg>
            墨正在浮上來
          </>
        )}
        {ended && (items.length ? '今晚的夢到這裡' : empty)}
      </div>
      {error != null && <LoadError error={error} onRetry={loadMore} />}
    </div>
  )
}
