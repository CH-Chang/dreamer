import type { ArtworkView, FeedItem } from '@dreamer/core'
import { memo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon, OmenAvatar } from '../../shared/motifs'
import { useReducedMotionSafe } from '../../shared/ui/motion/useReducedMotionSafe'
import { kindChoices } from '../dreams/dream-options'
import { personAddress } from '../people/use-person'
import { FeedMedia } from './FeedMedia'
import type { Sheet } from './FeedPage'
import { FeedText } from './FeedText'
import { useShareDream } from './use-share-dream'

interface Props {
  dream: FeedItem
  cover: ArtworkView | undefined
  isCurrent: boolean
  muted: boolean
  onToggleSound: () => void
  onOpen: (kind: Sheet, dream: FeedItem) => void
}

const dayOf = (date: string) => {
  const [, month, day] = date.split('-').map(Number)
  return `${month} 月 ${day} 日`
}

const sleepOf = ({ kind }: FeedItem) => kindChoices.find(({ value }) => value === kind)?.label

export const FeedSlide = memo(function FeedSlide({ dream, cover, isCurrent, muted, onToggleSound, onOpen }: Props) {
  const isReduced = useReducedMotionSafe()
  const [held, setHeld] = useState(isReduced)
  const { share, note } = useShareDream(dream)
  const { author, comment_count: comments } = dream
  const title = dream.title || '無標題'

  if (!isCurrent && held !== isReduced) setHeld(isReduced)

  return (
    <article inert={!isCurrent} data-current={isCurrent || undefined} className="feed-slide">
      {cover ? (
        <FeedMedia
          artwork={cover}
          title={title}
          playing={isCurrent && !held}
          muted={muted}
          onToggle={() => setHeld(!held)}
        />
      ) : (
        <FeedText id={dream.id} text={dream.description} />
      )}
      <div className="feed-caption">
        {author && (
          <Link to={personAddress(author.handle)} className="feed-author">
            <OmenAvatar seed={author.handle} src={author.avatar_url} name={author.name} />
            <span className="wrap-anywhere">{author.name}</span>
            <small>@{author.handle}</small>
          </Link>
        )}
        <h2>
          <Link to={`/dream/${dream.id}`}>{title}</Link>
        </h2>
        {cover && <p className="feed-gist">{dream.description}</p>}
        <p className="feed-day">
          <time dateTime={dream.date}>{dayOf(dream.date)}</time>
          <span>{sleepOf(dream)}</span>
          <button type="button" onClick={() => onOpen('text', dream)}>
            看全文
          </button>
        </p>
      </div>
      <div className="feed-deeds">
        <button
          type="button"
          aria-label={comments ? `看留言，${comments} 則` : '看留言'}
          onClick={() => onOpen('comments', dream)}
        >
          <Icon name="comment" />
          {comments || '留言'}
        </button>
        {cover?.kind === 'video' && (
          <button type="button" aria-label={muted ? '開啟聲音' : '關閉聲音'} onClick={onToggleSound}>
            <Icon name={muted ? 'mute' : 'sound'} />
            聲音
          </button>
        )}
        <button type="button" onClick={share}>
          <Icon name="share" />
          <span aria-live="polite">{note || '分享'}</span>
        </button>
        <Link to={`/dream/${dream.id}`}>
          <Icon name="open" />
          夢境頁
        </Link>
      </div>
    </article>
  )
})
