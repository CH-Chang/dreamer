import type { MatchChat, MessageView } from '@dreamer/core'
import { useEffect, useRef, useState } from 'react'
import { Icon, OmenAvatar } from '../../shared/motifs'
import { sceneBus } from '../../shared/scene'
import { DreamLink, IconButton } from '../../shared/ui/motion'
import { LoadError } from '../../shared/ui/Notice'
import { Skeleton } from '../../shared/ui/Skeleton'
import {
  matchKey,
  noThread,
  refreshThread,
  useMessages,
  watchConversation,
  type Thread,
} from '../../stores/messages'
import { matchesAddress } from '../messages/addresses'
import { Composer } from '../messages/Composer'
import { MessageList } from '../messages/MessageList'
import { useComposer } from '../messages/use-composer'
import { Constellation } from './Constellation'
import { Facts } from './Facts'
import { MatchDialog, type MatchStep } from './MatchDialog'
import { progressOf } from './names'
import { Reveal } from './Reveal'
import { RevealRequest } from './RevealRequest'
import { TopicHints } from './TopicHints'

export function MatchConversation({ code, onLeave }: { code: string; onLeave: () => void }) {
  const key = matchKey(code)
  const thread = useMessages((state) => state.threads[key]) ?? noThread
  const { chat, error } = thread

  useEffect(() => watchConversation(key), [key])

  if (chat && !chat.handle) return <AnonymousChat chat={chat} thread={thread} onLeave={onLeave} />

  return (
    <section className="mail-open" aria-label="夢友">
      <header className="mail-head">
        <BackToMatches />
      </header>
      {chat?.handle && <Reveal chat={chat} handle={chat.handle} />}
      {!chat && error != null && <LoadError error={error} onRetry={() => refreshThread(key)} />}
      {!chat && error == null && (
        <div className="grid gap-4 p-5">
          <Skeleton className="h-12 w-2/3" />
          <Skeleton decorative className="ml-auto h-12 w-1/2" />
        </div>
      )}
    </section>
  )
}

const BackToMatches = () => (
  <DreamLink
    to={matchesAddress()}
    variant="quiet"
    aria-label="回到夢友"
    className="btn-icon"
    icon={<Icon name="back" />}
  />
)

function AnonymousChat({ chat, thread, onLeave }: { chat: MatchChat; thread: Thread; onLeave: () => void }) {
  const { code, stranger, stage, state, closesAt } = chat
  const key = matchKey(code)
  const composer = useComposer(key, false, '認出彼此後才能傳檔案')
  const [step, setStep] = useState<MatchStep | null>(null)
  const [message, setMessage] = useState<MessageView | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [seenStage, setSeenStage] = useState(stage)
  const starsRef = useRef<HTMLButtonElement>(null)
  const lightStage = useRef(stage)
  const hasNewStage = stage > seenStage
  const isOpen = state === 'open'

  useEffect(() => {
    if (stage <= lightStage.current) return
    lightStage.current = stage
    const { left, top, width, height } = starsRef.current!.getBoundingClientRect()
    sceneBus.pulse(left + width / 2, top + height / 2, 1.4)
  }, [stage])

  return (
    <section className="mail-open match-open" aria-label={`和 ${stranger.alias} 的匿名聊天`}>
      <header className="mail-head">
        <BackToMatches />
        <OmenAvatar seed={stranger.seed} name={stranger.alias} size={36} />
        <div className="min-w-0 flex-1 leading-normal">
          <h2 className="truncate text-[1.0625rem]">{stranger.alias}</h2>
          <p className="truncate text-label text-fore-dim stranger-facts">
            <Facts stranger={stranger} />
          </p>
        </div>
        <IconButton label="聊天選項" onClick={() => setStep('chat')}>
          <Icon name="more" />
        </IconButton>
      </header>
      <button
        ref={starsRef}
        type="button"
        className="star-strip"
        data-new={hasNewStage || undefined}
        onClick={() => {
          setSeenStage(stage)
          setStep('stars')
        }}
      >
        <Constellation seed={code} stage={stage} />
        <span>
          <span className="sr-only">星圖，</span>
          {hasNewStage ? '新的星亮了，看看打開了什麼' : isOpen ? progressOf(chat) : '你們的星圖'}
        </span>
      </button>
      <MessageList
        handle={key}
        thread={thread}
        withLinks={false}
        onOptions={(chosen) => {
          setNotice(null)
          setMessage(chosen)
          setStep('message')
        }}
      />
      <div className="mail-foot">
        <p role="status" className="text-label text-fore-dim">
          {notice}
        </p>
        <p role="status" className="sr-only">
          {hasNewStage && '新的星亮了'}
        </p>
        {isOpen && closesAt && <p className="mail-hint">太久沒有說話，聊天快要結束了。傳一則訊息就能繼續。</p>}
        {!isOpen && <p className="mail-hint">這段聊天已經結束。</p>}
        {isOpen && stage === 4 && <RevealRequest chat={chat} />}
        {isOpen && (
          <>
            <TopicHints
              omens={stranger.omens}
              isFirst={!thread.items.length}
              onPick={(topic) => {
                composer.write(topic)
                composer.inputRef.current?.focus()
              }}
            />
            <Composer composer={composer} />
          </>
        )}
      </div>
      <MatchDialog
        chat={chat}
        message={message}
        step={step}
        onStep={setStep}
        onLeave={onLeave}
        onNotice={setNotice}
      />
    </section>
  )
}
