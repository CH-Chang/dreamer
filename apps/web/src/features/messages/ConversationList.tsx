import type { ConversationView, MessageBox } from '@dreamer/core'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { OmenAvatar } from '../../shared/motifs'
import { DreamButton, DreamLink } from '../../shared/ui/motion'
import { LoadError } from '../../shared/ui/Notice'
import { Skeleton } from '../../shared/ui/Skeleton'
import { useInView } from '../../shared/use-in-view'
import { loadMoreConversations, refreshBox, useMessages, watchBox } from '../../stores/messages'
import { excerptOf, shortTime } from './format'

interface Props {
  box: MessageBox
  active: string | undefined
  addressOf: (handle: string) => string
  onBox: (box: MessageBox) => void
}

const boxes: { value: MessageBox; label: string }[] = [
  { value: 'open', label: '訊息' },
  { value: 'requests', label: '訊息請求' },
]

export function ConversationList({ box, active, addressOf, onBox }: Props) {
  const { items, cursor, loaded, loading, error } = useMessages((state) => state.boxes[box])
  const unread = useMessages((state) => state.unread)
  const end = useInView('400px 0px', '.mail-list')

  useEffect(() => watchBox(box), [box])

  useEffect(() => {
    if (end.inView && cursor && !loading && !error) void loadMoreConversations(box)
  }, [end.inView, cursor, loading, error, box])

  return (
    <div className="mail-list">
      <h1 className="font-serif text-heading">訊息</h1>
      <div role="group" aria-label="對話種類" className="flex flex-wrap gap-2">
        {boxes.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={box === value}
            onClick={() => box !== value && onBox(value)}
            className="chip"
          >
            {label}
            {unread[value] > 0 && <Unread count={unread[value]} unit="個未讀的對話" />}
          </button>
        ))}
      </div>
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

const Unread = ({ count, unit }: { count: number; unit: string }) => (
  <span className="unread-mark">
    {count > 99 ? '99+' : count}
    <span className="sr-only"> {unit}</span>
  </span>
)

function Row({ conversation, to, isActive }: { conversation: ConversationView; to: string; isActive: boolean }) {
  const { person, state, last, unread, updated_at } = conversation

  return (
    <Link to={to} aria-current={isActive ? 'page' : undefined} className="mail-row">
      <OmenAvatar seed={person.handle} src={person.avatar_url || undefined} name={person.name} size={44} />
      <span className="mail-row-text">
        <strong>{person.name}</strong>
        <span data-unread={unread > 0 || undefined}>
          {state === 'requested' ? '等待對方接受' : last && excerptOf(last)}
        </span>
      </span>
      <span className="mail-row-side">
        <time dateTime={updated_at}>{shortTime(updated_at)}</time>
        {unread > 0 && <Unread count={unread} unit="則未讀" />}
      </span>
    </Link>
  )
}

const NoConversations = ({ box }: { box: MessageBox }) =>
  box === 'requests' ? (
    <p className="py-6 text-fore-dim">沒有訊息請求</p>
  ) : (
    <div className="grid justify-items-start gap-4 py-6">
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
