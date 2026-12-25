import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  type AnimationEvent,
  type CSSProperties,
  type RefObject,
} from 'react'
import { useNavigationType } from 'react-router-dom'
import { Skeleton } from '../../shared/ui/Skeleton'
import { useLeftPlace } from '../../shared/use-left-place'
import { lendShownPicture } from '../public-dreams/shared-picture'
import { arrangeTiles } from './arrange-tiles'
import './explore.css'
import { GalleryTile, type Tile } from './GalleryTile'
import { useSiftedTiles } from './sift'
import { tileElementId, useGlints } from './tile-sight'
import { useColumns } from './use-columns'

export type { Tile }

const SKELETON_TILES = 12
const TURNS_EVERY = 7

interface Props {
  label: string
  placeKey: string
  // Undefined while the first tiles load.
  tiles: Tile[] | undefined
}

const endGlint = ({ target }: AnimationEvent) => {
  const tile = (target as Element).closest<HTMLElement>('[data-glint]')
  if (tile) delete tile.dataset.glint
}

export function TileGrid({ label, placeKey, tiles }: Props) {
  const listRef = useRef<HTMLUListElement>(null)
  const columns = useColumns()
  const shapes = useMemo(() => arrangeTiles(tiles?.map(({ cover }) => cover?.kind) ?? [], columns), [tiles, columns])
  const onOpen = useReturn(listRef, placeKey)
  useSiftedTiles(listRef, tiles)
  useGlints()

  return (
    <div className="tile-table">
      <ul
        ref={listRef}
        aria-label={label}
        className="tile-grid"
        style={{ '--columns': columns } as CSSProperties}
        onAnimationEnd={endGlint}
      >
        {tiles?.map(({ id, title, description, cover, to, author, visibility }, index) => (
          <GalleryTile
            key={id}
            {...{ id, title, description, cover, to, author, visibility, onOpen }}
            shape={shapes[index]}
            turning={cover?.kind === 'comic' && index % TURNS_EVERY === 4}
            pale={index % 2 === 0}
          />
        )) ??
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
