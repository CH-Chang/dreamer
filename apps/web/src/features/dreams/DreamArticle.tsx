import type { AuthoredDream } from '@dreamer/core'
import { useId, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { OmenAvatar } from '../../shared/motifs'
import { MessageBox } from '../../shared/ui/MessageBox'
import { Row, Rows } from '../../shared/ui/Row'
import { useCapabilities } from '../../stores/connection'
import { TagChips } from '../categories/TagChips'
import { KeepsakeRow } from '../keepsakes/KeepsakeRow'
import { personAddress } from '../people/use-person'
import { PostcardRow } from '../postcards/PostcardRow'
import { summaryOf } from './dream-options'
import { EditHistory } from './EditHistory'
import { ShareLinks } from './ShareLinks'
import { TitleChoices } from './TitleChoices'
import { useDeleteDream } from './use-dream'

interface Props {
  dream: AuthoredDream
  isOwner: boolean
}

const LONGEST_UPRIGHT_TITLE = 24

export function DreamHead({ dream, isOwner }: Props) {
  const { author, title } = dream

  return (
    <header className="dream-head" data-long={title.length > LONGEST_UPRIGHT_TITLE || undefined}>
      <h1 className="wrap-anywhere">{title || '無標題'}</h1>
      <div className="dream-by">
        <p>
          <DreamDate date={dream.date} /> · <span>{summaryOf(dream)}</span>
        </p>
        {!isOwner && author && (
          <Link to={personAddress(author.handle)}>
            <OmenAvatar seed={author.handle} src={author.avatar_url || undefined} name={author.name} />
            <span>{author.name}</span>
          </Link>
        )}
      </div>
    </header>
  )
}

export const DreamTale = ({ dream, isOwner }: Props) => (
  <section aria-label="夢境" className="dream-tale">
    <p className="dream-words">{dream.description}</p>
    <TagChips tags={dream.tags} owner={isOwner ? undefined : dream.author?.handle} />
    {isOwner && <TitleChoices dream={dream} />}
  </section>
)

interface ActionProps {
  dream: AuthoredDream
  comicUrl: string | undefined
  onEdit: () => void
}

export function DreamActions({ dream, isOwner, comicUrl, onEdit }: Props & ActionProps) {
  const { sharing } = useCapabilities()
  const isShared = sharing && dream.visibility === 'public'

  return (
    (isOwner || isShared) && (
      <div className="dream-actions">
        {isShared && <ShareLinks dream={dream} />}
        {isOwner && <OwnerActions dream={dream} comicUrl={comicUrl} onEdit={onEdit} />}
      </div>
    )
  )
}

function DreamDate({ date }: { date: string }) {
  const [year, month, day] = date.split('-')
  return (
    <time dateTime={date}>
      <span className="dream-year">{year}</span> 年 <span>{Number(month)}</span> 月 <span>{Number(day)}</span> 日
    </time>
  )
}

function OwnerActions({ dream, comicUrl, onEdit }: ActionProps) {
  const navigate = useNavigate()
  const historyId = useId()
  const [showHistory, setShowHistory] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const deletion = useDeleteDream(dream, () => navigate('/calendar', { replace: true }))

  return (
    <>
      <Rows>
        <Row icon="edit" label="編輯" onClick={onEdit} />
        <Row
          icon="history"
          label="編輯紀錄"
          aria-expanded={showHistory}
          aria-controls={showHistory ? historyId : undefined}
          onClick={() => setShowHistory(!showHistory)}
        />
        {showHistory && (
          <li id={historyId}>
            <EditHistory dreamId={dream.id} />
          </li>
        )}
        <PostcardRow dream={dream} comicUrl={comicUrl} />
        <KeepsakeRow dream={dream} />
        <Row icon="trash" label="刪除" tone="warn" onClick={() => setConfirming(true)} />
      </Rows>
      <MessageBox
        open={confirming}
        title="刪除夢境"
        message="作品紀錄、留言與編輯紀錄會一起刪除，而且無法復原。"
        confirmText="刪除"
        busy={deletion.busy}
        error={deletion.error}
        onConfirm={deletion.run}
        onCancel={() => setConfirming(false)}
      />
    </>
  )
}
