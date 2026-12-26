import type { ConversationView, MessageView, PersonView } from '@dreamer/core'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon, OmenAvatar } from '../../shared/motifs'
import { DreamButton, DreamLink, IconButton } from '../../shared/ui/motion'
import { ErrorText, LoadError } from '../../shared/ui/Notice'
import { Skeleton } from '../../shared/ui/Skeleton'
import { useAction } from '../../shared/use-action'
import {
  forgetConversation,
  noThread,
  refreshThread,
  rememberConversation,
  useMessages,
  watchConversation,
} from '../../stores/messages'
import { gateway } from '../../stores/session'
import { personAddress } from '../people/use-person'
import { Composer } from './Composer'
import { ConversationDialog, type Step } from './ConversationDialog'
import { hasPage } from './format'
import { MessageList } from './MessageList'
import { useComposer } from './use-composer'

interface Props {
  handle: string
  listAddress: string
  onLeave: () => void
}

const areFriends = ({ follows, followedBy }: PersonView) => follows && followedBy

const canAttachTo = ({ state, person }: ConversationView) =>
  state === 'open' || state === 'request' || (state === 'new' && areFriends(person))

export function Conversation({ handle, listAddress, onLeave }: Props) {
  const thread = useMessages((state) => state.threads[handle]) ?? noThread
  const { conversation, error } = thread
  const composer = useComposer(handle, conversation !== null && canAttachTo(conversation))
  const [step, setStep] = useState<Step | null>(null)
  const [message, setMessage] = useState<MessageView | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => watchConversation(handle), [handle])

  if (!conversation) {
    return (
      <section className="mail-open">
        <header className="mail-head">
          <BackToList to={listAddress} />
        </header>
        {error ? (
          <LoadError error={error} onRetry={() => refreshThread(handle)} />
        ) : (
          <div className="grid gap-4 p-5">
            <Skeleton className="h-12 w-2/3" />
            <Skeleton decorative className="ml-auto h-12 w-1/2" />
            <Skeleton decorative className="h-12 w-3/5" />
          </div>
        )}
      </section>
    )
  }

  const { person, state } = conversation
  const isKnown = hasPage(person.handle)

  return (
    <section className="mail-open" aria-label={`和 ${person.name} 的對話`} {...(state !== 'closed' && composer.dropArea)}>
      <header className="mail-head">
        <BackToList to={listAddress} />
        <OmenAvatar seed={person.handle} src={person.avatar_url || undefined} name={person.name} size={36} />
        <h2 className="mail-name">
          {isKnown ? <Link to={personAddress(person.handle)}>{person.name}</Link> : person.name}
        </h2>
        <IconButton label="對話選項" onClick={() => setStep('person')}>
          <Icon name="more" />
        </IconButton>
      </header>
      <MessageList
        handle={handle}
        thread={thread}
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
        {state === 'request' && (
          <RequestBanner person={person} onStep={setStep} onLeave={onLeave} />
        )}
        {state === 'new' && !areFriends(person) && (
          <p className="mail-hint">你們還不是好友，可以先傳一則文字訊息，對方接受後才能繼續。</p>
        )}
        {state === 'requested' && <p className="mail-hint">對方接受後才能繼續傳訊息。</p>}
        {state === 'closed' && <p className="mail-hint">{person.blocked ? '你已封鎖對方。' : '無法再傳訊息給對方。'}</p>}
        {(state === 'new' || state === 'request' || state === 'open') && <Composer composer={composer} />}
      </div>
      {composer.isDropping && <p className="mail-drop">放開就能加入</p>}
      <ConversationDialog
        person={person}
        isKnown={isKnown}
        message={message}
        step={step}
        onStep={setStep}
        onLeave={onLeave}
        onNotice={setNotice}
      />
    </section>
  )
}

const BackToList = ({ to }: { to: string }) => (
  <DreamLink to={to} variant="quiet" aria-label="回到訊息" className="btn-icon md:hidden" icon={<Icon name="back" />} />
)

interface BannerProps {
  person: PersonView
  onStep: (step: Step) => void
  onLeave: () => void
}

function RequestBanner({ person: { handle, name }, onStep, onLeave }: BannerProps) {
  const accept = useAction(async () => rememberConversation(await gateway().messages.accept(handle)))
  const decline = useAction(async () => {
    await gateway().messages.decline(handle)
    forgetConversation(handle)
    onLeave()
  })
  const isBusy = accept.busy || decline.busy

  return (
    <div role="group" aria-label="訊息請求" className="mail-request">
      <p>{name} 想和你說話。接受或回覆後，你們就能互相傳訊息。拒絕時對方不會知道。</p>
      <div className="flex flex-wrap gap-2">
        <DreamButton type="button" size="sm" loading={accept.busy} disabled={isBusy} onClick={accept.run}>
          接受
        </DreamButton>
        <DreamButton
          type="button"
          variant="ghost"
          size="sm"
          loading={decline.busy}
          disabled={isBusy}
          onClick={decline.run}
        >
          拒絕
        </DreamButton>
        <DreamButton type="button" variant="quiet" size="sm" onClick={() => onStep('block')}>
          封鎖
        </DreamButton>
        <DreamButton type="button" variant="quiet" size="sm" onClick={() => onStep('report-person')}>
          檢舉
        </DreamButton>
      </div>
      <ErrorText>{accept.error ?? decline.error}</ErrorText>
    </div>
  )
}
