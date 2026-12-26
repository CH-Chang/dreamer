import type { CommentView } from '@dreamer/core'
import { Link } from 'react-router-dom'
import { localDate } from '../../shared/dates'
import { Icon, OmenAvatar } from '../../shared/motifs'
import { DreamButton, IconButton } from '../../shared/ui/motion'
import { personAddress } from '../people/use-person'
import { splitMentions } from './mentions'

interface Props {
  comment: CommentView
  isNew: boolean
  onReply?: () => void
  onDelete?: () => void
  onMore?: () => void
}

export function CommentItem({ comment, isNew, onReply, onDelete, onMore }: Props) {
  const { author, content, mentions, created_at } = comment

  // Its author has left, and it stays only to hold the replies.
  if (!author) return <p className="py-2 text-[0.9375rem] text-fore-faint">這則留言已刪除</p>

  return (
    <div className="note" data-new={isNew || undefined}>
      <p className="note-by">
        <Link to={personAddress(author.handle)}>
          <OmenAvatar seed={author.handle} src={author.avatar_url ?? undefined} name={author.name} size={24} />
          <span className="wrap-anywhere">{author.name}</span>
        </Link>
        <time dateTime={created_at}>{localDate(created_at)}</time>
      </p>
      <p className="whitespace-pre-wrap">
        {splitMentions(content, mentions).map(({ text, mentioned }, index) =>
          mentioned ? (
            <Link key={index} to={personAddress(mentioned.handle)} className="note-mention">
              {text}
            </Link>
          ) : (
            text
          ),
        )}
      </p>
      {(onReply || onDelete || onMore) && (
        <div className="note-actions">
          {onReply && (
            <DreamButton type="button" variant="quiet" size="sm" onClick={onReply}>
              回覆
            </DreamButton>
          )}
          {onDelete && (
            <DreamButton type="button" variant="quiet" size="sm" onClick={onDelete}>
              刪除
            </DreamButton>
          )}
          {onMore && (
            <IconButton label={`${author.name} 的更多選項`} aria-haspopup="dialog" onClick={onMore} className="ml-auto">
              <Icon name="more" />
            </IconButton>
          )}
        </div>
      )}
    </div>
  )
}
