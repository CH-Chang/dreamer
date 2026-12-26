import type { Author } from '@dreamer/core'
import { useState } from 'react'
import { Icon, OmenAvatar } from '../../shared/motifs'
import { DreamLink, IconButton } from '../../shared/ui/motion'
import { LoadError } from '../../shared/ui/Notice'
import { Skeleton } from '../../shared/ui/Skeleton'
import { useCapabilities } from '../../stores/connection'
import { useSession } from '../../stores/session'
import { Gallery } from '../explore/Gallery'
import { FollowCounts } from '../social/FollowCounts'
import { PersonDialog } from '../social/PersonDialog'
import { RelationButton } from '../social/RelationButton'
import { BackButton } from './BackButton'
import { messagesAddress, usePerson } from './use-person'

export default function PersonPage({ handle }: { handle: string }) {
  const { person, error, reload } = usePerson(handle)
  const { social } = useCapabilities()
  const isBlocked = person?.relation?.blocked

  if (error) return <LoadError error={error} onRetry={reload} />
  if (person === null) return <NobodyFound />

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <BackButton />
        {person ? (
          <>
            <div className="flex items-center gap-5">
              <OmenAvatar seed={person.handle} src={person.avatar_url} size={68} name={person.name} />
              <div className="min-w-0">
                <h1 className="font-serif text-title wrap-anywhere">{person.name}</h1>
                <p className="text-label text-accent">@{person.handle}</p>
                {person.bio && (
                  <p className="max-w-[28em] whitespace-pre-wrap text-[0.9375rem] wrap-anywhere">{person.bio}</p>
                )}
                {!isBlocked && <p className="text-label text-fore-dim">{person.public_dreams} 個公開的夢</p>}
              </div>
            </div>
            {social && !isBlocked && <FollowCounts handle={person.handle} counts={person} />}
            {social && <PersonActions person={person} />}
          </>
        ) : (
          <Skeleton className="h-44 w-64" />
        )}
      </header>
      {isBlocked ? (
        <p className="py-8 text-fore-dim">你封鎖了這個人，看不到彼此的夢和留言。</p>
      ) : (
        <Gallery author={handle} empty="還沒有公開的夢" />
      )}
    </div>
  )
}

function PersonActions({ person }: { person: Author }) {
  const user = useSession((state) => state.user)
  const [choosing, setChoosing] = useState(false)
  const { handle, name, relation } = person
  if (handle === user?.handle) return null

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <RelationButton person={person} relation={relation} />
      {!relation?.blocked && (
        <DreamLink to={messagesAddress(handle)} variant="ghost" icon={<Icon name="comment" />}>
          傳訊息
        </DreamLink>
      )}
      {user && (
        <IconButton label={`${name} 的更多選項`} aria-haspopup="dialog" onClick={() => setChoosing(true)}>
          <Icon name="more" />
        </IconButton>
      )}
      <PersonDialog person={choosing ? person : null} onClose={() => setChoosing(false)} />
    </div>
  )
}

const NobodyFound = () => (
  <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-4 text-center">
    <h1 className="font-serif text-title">找不到這位作夢的人</h1>
    <DreamLink to="/explore" variant="ghost">
      回到探索
    </DreamLink>
  </div>
)
