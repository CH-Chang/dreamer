import type { ArtworkView, FeedItem, Visibility } from '@dreamer/core'
import { memo } from 'react'
import { Link } from 'react-router-dom'
import { useMediaUrl } from '../../shared/media/use-media-url'
import { Icon, Omen } from '../../shared/motifs'
import { prefersReducedMotion } from '../../shared/ui/motion/useReducedMotionSafe'
import { isPictureReady, thumbnailOf, usePicture } from '../public-dreams/pictures'
import { lendPicture } from '../public-dreams/shared-picture'
import type { TileShape } from './arrange-tiles'
import { tileElementId, useTileSight } from './tile-sight'
import { useTilePreview } from './use-tile-preview'

export interface Tile {
  id: string
  title: string
  description: string
  cover: ArtworkView | undefined
  to: string
  author?: FeedItem['author']
  visibility?: Visibility
}

interface Props extends Tile {
  shape: TileShape
  turning: boolean
  pale: boolean
  onOpen: (elementId: string) => void
}

const NAME_LENGTH = 40
const EXCERPT_LENGTH = 160

export const GalleryTile = memo(function GalleryTile({
  id,
  title,
  description,
  cover,
  to,
  author,
  visibility,
  shape,
  turning,
  pale,
  onOpen,
}: Props) {
  const thumbnail = cover ? thumbnailOf(cover.url) : null
  const { ref, isNear } = useTileSight(() => thumbnail !== null && isPictureReady(thumbnail))
  const { picture, error } = usePicture(isNear ? thumbnail : null)
  const isVideo = cover?.kind === 'video'
  const { previewing, handlers } = useTilePreview(isVideo)
  const name = title || description.slice(0, NAME_LENGTH)
  const isPrivate = visibility === 'private'
  const opensFeed = to.startsWith('/feed')

  return (
    <li ref={ref} data-tile={id} data-shape={shape} className="tile">
      <Link
        id={tileElementId(id)}
        to={to}
        state={{ opened: true }}
        viewTransition={opensFeed && !prefersReducedMotion()}
        onClick={({ currentTarget }) => {
          onOpen(currentTarget.id)
          if (opensFeed) lendPicture(currentTarget)
        }}
        {...handlers}
        aria-label={cover ? `${name} ${isVideo ? '影片' : '漫畫'}${isPrivate ? '，私人' : ''}` : undefined}
        data-turning={turning || undefined}
        className="tile-slab"
      >
        <span className="tile-face">
          {cover && !error ? (
            <>
              {picture ? (
                <img src={picture.src} alt="" className="tile-picture" />
              ) : (
                isNear && <span className="shimmer absolute inset-0" />
              )}
              {previewing && <Preview url={cover.url} />}
              <span className="tile-plate">
                <strong>{name}</strong>
                {author && <small>{author.name}</small>}
              </span>
            </>
          ) : (
            <span className="tile-scrap" data-pale={pale || undefined}>
              <strong>{name}</strong>
              <span>{title && description.slice(0, EXCERPT_LENGTH)}</span>
              {author && <small>{author.name}</small>}
            </span>
          )}
          {isVideo && (
            <span className="tile-mark right-1.5">
              <Icon name="play" />
            </span>
          )}
          {isPrivate && (
            <span className="tile-mark left-1.5">
              <Icon name="lock" />
              <span className="sr-only">私人</span>
            </span>
          )}
        </span>
        {turning && (
          <span className="tile-back">
            <Omen seed={id} />
          </span>
        )}
      </Link>
    </li>
  )
})

function Preview({ url }: { url: string }) {
  const { src } = useMediaUrl(url)
  return src && <video src={src} muted autoPlay loop playsInline className="tile-picture" />
}
