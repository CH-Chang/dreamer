import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type RefObject,
} from 'react'
import { useNavigationType } from 'react-router-dom'
import { Skeleton } from '../../shared/ui/Skeleton'
import { useLeftPlace } from '../../shared/use-left-place'
import type { AdCard, AdSlot } from '../ads/ads'
import { AdTile } from '../ads/AdTile'
import { lendShownPicture } from '../public-dreams/shared-picture'
import { arrangeTiles } from './arrange-tiles'
import './explore.css'
import { GalleryTile, type Tile } from './GalleryTile'
import { useSiftedTiles } from './sift'
import { tileElementId } from './tile-sight'
import { useColumns } from './use-columns'

export type { Tile }

const SKELETON_TILES = 12

interface Props {
  label: string
  placeKey: string
  // Undefined while the first tiles load.
  tiles: (Tile | AdSlot<AdCard>)[] | undefined
}

export function TileGrid({ label, placeKey, tiles }: Props) {
  const listRef = useRef<HTMLUListElement>(null)
  const columns = useColumns()
  const shapes = useMemo(() => arrangeTiles(tiles?.map((tile) => ('ad' in tile ? undefined : tile.cover?.kind)) ?? [], columns), [tiles, columns])
  const onOpen = useReturn(listRef, placeKey)
  useSiftedTiles(listRef, tiles)

  return (
    <div className="tile-table">
      <ul
        ref={listRef}
        aria-label={label}
        className="tile-grid"
        style={{ '--columns': columns } as CSSProperties}
      >
        {tiles?.map((tile, index) => {
          if ('ad' in tile) return <AdTile key={tile.id} {...tile} />
          const { id, title, description, cover, to, author, visibility } = tile
          return (
            <GalleryTile
              key={id}
              {...{ id, title, description, cover, to, author, visibility, onOpen }}
              shape={shapes[index]}
            />
          )
        }) ??
          Array.from({ length: SKELETON_TILES }, (_, index) => (
            <li key={index} aria-hidden="true">
              <Skeleton decorative className="h-full rounded-none" />
            </li>
          ))}
      </ul>
    </div>
  )
}

// Coming back finds every tile in place at once, so the picture can shrink into its own.
function useReturn(listRef: RefObject<HTMLUListElement | null>, placeKey: string) {
  const isReturning = useNavigationType() === 'POP'

  useLayoutEffect(() => {
    if (!isReturning) return
    for (const { dataset } of listRef.current!.querySelectorAll<HTMLElement>('.tile')) {
      dataset.up = ''
      dataset.still = ''
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const leaveAt = useLeftPlace(placeKey)
  const latestLeaveAt = useRef(leaveAt)
  useLayoutEffect(() => {
    latestLeaveAt.current = leaveAt
  })

  useLayoutEffect(() => {
    if (isReturning) lendShownPicture((id) => document.getElementById(tileElementId(id)))
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return useCallback((elementId: string) => latestLeaveAt.current(elementId), [])
}
