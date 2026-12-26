import type { MessageView } from '@dreamer/core'
import { Fragment, useMemo } from 'react'
import { dayOf, relativeDay } from '../../shared/dates'
import { DreamButton } from '../../shared/ui/motion'
import { Icon } from '../../shared/motifs'
import { loadOlder, type Thread } from '../../stores/messages'
import { excerptOf } from './format'
import { MessageItem, OutgoingItem } from './MessageItem'
import { useOutbox } from './outbox'
import { useThreadScroll } from './use-thread-scroll'

interface Props {
  handle: string
  thread: Thread
  // Links could tell who someone is.
  withLinks?: boolean
  onOptions: (message: MessageView) => void
}

export function MessageList({ handle, thread, withLinks = true, onOptions }: Props) {
  const { conversation, chat, items, cursor, loadingOlder } = thread
  const outbox = useOutbox((state) => state.items)
  const outgoing = useMemo(() => {
    const arrived = new Set(items.map(({ clientId }) => clientId))
    return outbox.filter((item) => item.handle === handle && !arrived.has(item.clientId))
  }, [outbox, items, handle])
  const messages = useMemo(() => [...items].reverse(), [items])
  const newest = messages.at(-1)
  const newestOutgoing = outgoing.at(-1)

  const { boxRef, hasNews, onScroll, toBottom } = useThreadScroll({
    handle,
    count: items.length,
    newest: newestOutgoing?.clientId ?? newest?.clientId,
    isMine: newestOutgoing !== undefined || (newest?.is_mine ?? false),
    unread: (conversation ?? chat)?.unread,
  })

  return (
    <div className="mail-thread">
      <div
        ref={boxRef}
        role="region"
        aria-label="對話內容"
        tabIndex={0}
        aria-busy={loadingOlder}
        onScroll={onScroll}
        className="mail-scroll"
      >
        <div>
          {cursor && (
            <DreamButton
              type="button"
              variant="quiet"
              size="sm"
              loading={loadingOlder}
              onClick={() => loadOlder(handle)}
              className="mx-auto flex"
            >
              更早的訊息
            </DreamButton>
          )}
          <ol className="messages">
            {messages.map((message, index) => {
              const day = dayOf(message.created_at)
              const startsDay = !messages[index - 1] || dayOf(messages[index - 1].created_at) !== day
              return (
                <Fragment key={message.id}>
                  {startsDay && (
                    <li className="message-day">
                      <time dateTime={day}>{relativeDay(day)}</time>
                    </li>
                  )}
                  <MessageItem
                    handle={handle}
                    message={message}
                    isRead={message.id === (conversation ?? chat)?.readUpTo}
                    withLinks={withLinks}
                    onOptions={onOptions}
                  />
                </Fragment>
              )
            })}
            {outgoing.map((item) => (
              <OutgoingItem key={item.clientId} outgoing={item} withLinks={withLinks} />
            ))}
          </ol>
        </div>
      </div>
      <p role="status" className="sr-only">
        {newest && !newest.is_mine && excerptOf(newest)}
      </p>
      {hasNews && (
        <DreamButton
          type="button"
          size="sm"
          icon={<Icon name="down" />}
          onClick={toBottom}
          className="mail-news"
        >
          新訊息
        </DreamButton>
      )}
    </div>
  )
}
