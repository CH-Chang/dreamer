import type { MatchChat, MatchDream } from '@dreamer/core'
import type { ReactNode } from 'react'
import { dateLabel } from '../../shared/dates'
import { Constellation } from './Constellation'
import { Facts } from './Facts'
import { likenessNames, progressOf } from './names'
import { Omens } from './Omens'

export function StarChart({ chat }: { chat: MatchChat }) {
  const { code, stranger, stage, dreams, traits } = chat

  return (
    <div className="grid gap-5">
      <Constellation seed={code} stage={stage} />
      <p className="text-sm text-fore-dim">兩人都說過話，就算一個來回。</p>
      <ol className="star-chart">
        <Stage chat={chat} at={1} title="相像的夢">
          <p>{likenessNames[stranger.likeness]}</p>
          <p className="text-sm text-fore-dim stranger-facts">
            <Facts stranger={stranger} />
          </p>
          <Omens label="都夢見過" omens={stranger.omens} />
        </Stage>
        <Stage chat={chat} at={2} title="最像的一對夢">
          {dreams ? (
            <div className="grid gap-4">
              <Dream label="你的夢" dream={dreams.mine} />
              <Dream label="對方的夢" dream={dreams.theirs} />
            </div>
          ) : (
            <Gone />
          )}
        </Stage>
        <Stage chat={chat} at={3} title="常夢見的">
          {traits ? (
            <>
              <h4 className="field-label">對方</h4>
              <Omens label="對方常夢見的" omens={traits.theirs} />
              <h4 className="field-label mt-3">你</h4>
              <Omens label="你常夢見的" omens={traits.mine} />
              {traits.bio && (
                <>
                  <h4 className="field-label mt-3">對方的自我介紹</h4>
                  <p className="whitespace-pre-wrap wrap-anywhere">{traits.bio}</p>
                </>
              )}
            </>
          ) : (
            <Gone />
          )}
        </Stage>
        <Stage chat={chat} at={4} title="認出彼此">
          <p>{progressOf(chat)}</p>
        </Stage>
      </ol>
    </div>
  )
}

const Gone = () => <p className="text-sm text-fore-dim">現在看不到了。</p>

interface StageProps {
  chat: MatchChat
  at: number
  title: string
  children: ReactNode
}

const Stage = ({ chat, at, title, children }: StageProps) => (
  <li data-open={chat.stage >= at || undefined}>
    <h3 className="text-lg">{title}</h3>
    {chat.stage >= at ? (
      children
    ) : (
      <p className="text-sm text-fore-dim">
        {chat.stage === at - 1 ? `再聊 ${chat.nextStageAt! - chat.exchanges} 個來回就會打開` : '還在後面'}
      </p>
    )}
  </li>
)

const Dream = ({ label, dream: { title, description, date } }: { label: string; dream: MatchDream }) => (
  <article className="match-dream">
    <p className="field-label">
      {label}，<time dateTime={date}>{dateLabel(date)}</time>
    </p>
    {title && <h4 className="font-serif text-lg wrap-anywhere">{title}</h4>}
    <p className="font-whisper whitespace-pre-wrap wrap-anywhere">{description}</p>
  </article>
)
