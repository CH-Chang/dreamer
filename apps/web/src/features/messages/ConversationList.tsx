import type { ConversationView, MessageBox } from '@dreamer/core'
import { useEffect } from 'react'
import { Blank } from '../../shared/engraving'
import { OmenAvatar } from '../../shared/motifs'
import { DreamButton, DreamLink } from '../../shared/ui/motion'
import { LoadError } from '../../shared/ui/Notice'
import { Skeleton } from '../../shared/ui/Skeleton'
import { useInView } from '../../shared/use-in-view'
import { loadMoreConversations, refreshBox, useMessages, watchBox } from '../../stores/messages'
import { MatchingCard } from '../matching/MatchingCard'
import { excerptOf } from './format'
import { MailRow } from './MailRow'
import { MailTabs } from './MailTabs'

interface Props {
  box: MessageBox
  active: string | undefined
  addressOf: (handle: string) => string
}

export function ConversationList({ box, active, addressOf }: Props) {
  const { items, cursor, loaded, loading, error } = useMessages((state) => state.boxes[box])
  const end = useInView('400px 0px', '.mail-list')

  useEffect(() => watchBox(box), [box])

  useEffect(() => {
    if (end.inView && cursor && !loading && !error) void loadMoreConversations(box)
  }, [end.inView, cursor, loading, error, box])

  return (
    <div className="mail-list">
      <MailTabs active={box} handle={active} />
      {box === 'open' && <MatchingCard />}
      {!loaded && !error && <ListSkeleton />}
      {loaded && !items.length && <NoConversations box={box} />}
      <ul aria-label="對話" className="empty:hidden">
        {items.map((conversation) => (
          <li key={conversation.person.handle}>
            <Row
              conversation={conversation}
              to={addressOf(conversation.person.handle)}
              isActive={conversation.person.handle === active}
            />
          </li>
        ))}
      </ul>
      {error != null && !items.length && <LoadError error={error} onRetry={() => refreshBox(box)} />}
      <div ref={end.ref}>
        {cursor && (
          <DreamButton
            type="button"
            variant="quiet"
            size="sm"
            loading={loading}
            onClick={() => loadMoreConversations(box)}
          >
            更早的對話
          </DreamButton>
        )}
      </div>
    </div>
  )
}

function Row({ conversation, to, isActive }: { conversation: ConversationView; to: string; isActive: boolean }) {
  const { person, state, last, unread, updated_at } = conversation

  return (
    <MailRow
      to={to}
      isActive={isActive}
      seal={<OmenAvatar seed={person.handle} src={person.avatar_url || undefined} name={person.name} size={44} />}
      name={person.name}
      line={state === 'requested' ? '等待對方接受' : last && excerptOf(last)}
      unread={unread}
      time={updated_at}
    />
  )
}

const NoConversations = ({ box }: { box: MessageBox }) =>
  box === 'requests' ? (
    <p className="py-6 text-fore-dim">沒有訊息請求</p>
  ) : (
    <div className="grid justify-items-start gap-4 py-6">
      <Blank className="-ml-3.5" />
      <p className="text-fore-dim">還沒有對話。到對方的頁面按「傳訊息」，就能開始說話。</p>
      <DreamLink to="/explore" variant="ghost">
        到探索看看
      </DreamLink>
    </div>
  )

const ListSkeleton = () => (
  <div role="status" aria-label="載入對話中" className="grid gap-4">
    {[1, 2, 3].map((row) => (
      <div key={row} className="flex items-center gap-3">
        <Skeleton decorative className="size-11 shrink-0 rounded-full" />
        <Skeleton decorative className="h-10 flex-1" />
      </div>
    ))}
  </div>
)
