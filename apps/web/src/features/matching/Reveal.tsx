import type { MatchChat } from '@dreamer/core'
import { useEffect } from 'react'
import { Omen, OmenAvatar } from '../../shared/motifs'
import { refreshResources } from '../../shared/resource'
import { sceneBus } from '../../shared/engraving'
import { DreamLink } from '../../shared/ui/motion'
import { matchKey, refreshUnread } from '../../stores/messages'
import { useSession } from '../../stores/session'
import { messagesAddress } from '../messages/addresses'
import { moveFailed, useOutbox } from '../messages/outbox'
import { personAddress, usePerson } from '../people/use-person'
import { Constellation } from './Constellation'

const MEETING_MS = 1600

export function Reveal({ chat, handle }: { chat: MatchChat; handle: string }) {
  const me = useSession((state) => state.user)
  const { person } = usePerson(handle)
  const { code, stranger } = chat
  const name = person?.name ?? `@${handle}`
  const key = matchKey(code)
  const hasFailed = useOutbox(({ items }) => items.some((item) => item.handle === key && item.phase === 'failed'))

  useEffect(() => {
    if (hasFailed) moveFailed(key, handle)
  }, [hasFailed, key, handle])

  useEffect(() => {
    void refreshUnread()
    refreshResources('matching/chats')
  }, [])

  useEffect(() => {
    const meeting = setTimeout(() => sceneBus.pulse(undefined, undefined, 1.8), MEETING_MS)
    return () => clearTimeout(meeting)
  }, [])

  return (
    <div className="reveal">
      <Constellation seed={code} stage={4} joined />
      <div className="reveal-pair">
        <span className="reveal-ring" aria-hidden="true" />
        {me && <Figure seed={`${code}/${stranger.seed}`} handle={me.handle} name={me.name} src={me.avatar_url} />}
        <Figure seed={stranger.seed} handle={handle} name={name} src={person?.avatar_url} />
      </div>
      <div className="reveal-words">
        <h2 className="text-head">你們認出彼此了</h2>
        <p className="wrap-anywhere">
          {stranger.alias}是 {name}
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <DreamLink to={messagesAddress('open', handle)}>繼續聊天</DreamLink>
          <DreamLink to={personAddress(handle)} variant="ghost">
            看個人頁
          </DreamLink>
        </div>
      </div>
    </div>
  )
}

const Figure = ({ seed, handle, name, src }: { seed: string; handle: string; name: string; src?: string }) => (
  <figure className="reveal-figure">
    <div>
      <Omen seed={seed} className="reveal-seal" />
      <span className="reveal-face">
        <OmenAvatar seed={handle} src={src || undefined} name={name} size={112} />
      </span>
    </div>
    <figcaption>{name}</figcaption>
  </figure>
)
