import type { MatchDay } from '@dreamer/core'
import { DreamLink } from '../../shared/ui/motion'
import { LoadError } from '../../shared/ui/Notice'
import { Skeleton } from '../../shared/ui/Skeleton'
import { StrangerCard } from './StrangerCard'
import { useMatchDay } from './use-matching'

export function MatchDayView({ onChat }: { onChat: (code: string) => void }) {
  const { data: day, error, reload } = useMatchDay()

  if (!day) {
    return error ? (
      <LoadError error={error} onRetry={reload} />
    ) : (
      <div className="grid gap-5">
        <Skeleton className="h-52" />
        <Skeleton decorative className="h-52" />
      </div>
    )
  }

  const { suggestions, invitations, missingDreams } = day

  return (
    <div className="grid gap-8">
      {invitations.length > 0 && (
        <section aria-labelledby="match-invitations" className="grid min-w-0 gap-3">
          <h2 id="match-invitations" className="text-heading">
            想和你聊聊
          </h2>
          <p className="text-sm text-fore-dim">婉拒時對方不會知道。</p>
          <Strangers strangers={invitations} onChat={onChat} />
        </section>
      )}
      <section aria-labelledby="match-suggestions" className="grid min-w-0 gap-3">
        <h2 id="match-suggestions" className="text-heading">
          今天的夢友
        </h2>
        {missingDreams > 0 ? (
          <>
            <p>再公開 {missingDreams} 個夢，就會開始找和你相像的人。私人的夢不會用來配對。</p>
            <DreamLink to="/calendar" variant="ghost" className="justify-self-start">
              去寫夢
            </DreamLink>
          </>
        ) : (
          <>
            {suggestions.length > 0 ? (
              <Strangers strangers={suggestions} onChat={onChat} />
            ) : (
              <p>今天沒有新的人了。放寬條件或多公開幾個夢，會比較容易遇見。</p>
            )}
            <p className="text-sm text-fore-dim">每天午夜會有新的夢友。</p>
          </>
        )}
      </section>
    </div>
  )
}

interface StrangersProps {
  strangers: MatchDay['suggestions'] | MatchDay['invitations']
  onChat: (code: string) => void
}

const Strangers = ({ strangers, onChat }: StrangersProps) => (
  <ul className="strangers">
    {strangers.map((stranger, index) => (
      <StrangerCard
        key={stranger.code}
        stranger={stranger}
        index={index}
        count={strangers.length}
        onChat={onChat}
      />
    ))}
  </ul>
)
