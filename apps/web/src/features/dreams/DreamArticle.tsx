import type { AuthoredDream } from '@dreamer/core'
import { useId, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon, Moon, OmenAvatar } from '../../shared/motifs'
import { MessageBox } from '../../shared/ui/MessageBox'
import { DreamButton } from '../../shared/ui/motion'
import { useCapabilities } from '../../stores/connection'
import { TagChips } from '../categories/TagChips'
import { personAddress } from '../people/use-person'
import { summaryOf } from './dream-options'
import { EditHistory } from './EditHistory'
import { ShareLinks } from './ShareLinks'
import { TitleChoices } from './TitleChoices'
import { useDeleteDream } from './use-dream'

interface Props {
  dream: AuthoredDream
  isOwner: boolean
  onEdit: () => void
}

const LONGEST_UPRIGHT_TITLE = 24

const fullnessOf = (text: string) => Math.min(1, 0.15 + text.length / 400)

export function DreamArticle({ dream, isOwner, onEdit }: Props) {
  const { author, description, title } = dream
  const { sharing } = useCapabilities()

  return (
    <>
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
      <section aria-label="夢境" className="dream-tale">
        <div className="dream-moon">
          <Moon fill={fullnessOf(description)} />
        </div>
        <p className="dream-words">{description}</p>
        <TagChips tags={dream.tags} owner={isOwner ? undefined : author?.handle} />
        {isOwner && <TitleChoices dream={dream} />}
        {isOwner && <OwnerActions dream={dream} onEdit={onEdit} />}
        {sharing && dream.visibility === 'public' && <ShareLinks dream={dream} />}
      </section>
    </>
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

function OwnerActions({ dream, onEdit }: Omit<Props, 'isOwner'>) {
  const navigate = useNavigate()
  const historyId = useId()
  const [showHistory, setShowHistory] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const deletion = useDeleteDream(dream, () => navigate('/calendar', { replace: true }))

  return (
    <>
      <div className="flex flex-wrap gap-1">
        <DreamButton type="button" variant="ghost" icon={<Icon name="edit" />} onClick={onEdit}>
          編輯
        </DreamButton>
        <DreamButton
          type="button"
          variant="quiet"
          icon={<Icon name="history" />}
          aria-expanded={showHistory}
          aria-controls={showHistory ? historyId : undefined}
          onClick={() => setShowHistory(!showHistory)}
        >
          編輯紀錄
        </DreamButton>
        <DreamButton type="button" variant="quiet" icon={<Icon name="trash" />} onClick={() => setConfirming(true)}>
          刪除
        </DreamButton>
      </div>
      {showHistory && (
        <div id={historyId}>
          <EditHistory dreamId={dream.id} />
        </div>
      )}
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
