import type { ArtworkKind } from '@dreamer/core'
import { LoadError } from '../../shared/ui/Notice'
import { Skeleton } from '../../shared/ui/Skeleton'
import { PhaseMoon } from '../calendar/PhaseMoon'
import { useUsage } from '../artworks/use-artworks'

export const Quotas = () => (
  <section aria-label="我的額度" className="grid gap-x-12 border-t border-line md:grid-cols-2">
    <Quota kind="comic" label="漫畫" />
    <Quota kind="video" label="影片" />
  </section>
)

function Quota({ kind, label }: { kind: ArtworkKind; label: string }) {
  const { data: usage, error, reload } = useUsage(kind)

  if (!usage) return error ? <LoadError error={error} onRetry={reload} /> : <Skeleton className="h-14" />
  return (
    <div className="quota">
      <span className="text-fore">{label}</span>
      <Period label="今天" used={usage.daily} limit={usage.daily_limit} />
      <Period label="本月" used={usage.monthly} limit={usage.monthly_limit} />
    </div>
  )
}

const Period = ({ label, used, limit }: { label: string; used: number; limit: number }) => (
  <span className="flex items-center gap-2">
    <PhaseMoon phase={limit > 0 ? Math.max(0, 1 - used / limit) / 2 : 0} />
    <span>
      {label}{' '}
      <b className="font-medium whitespace-nowrap text-fore">
        {used} / {limit}
      </b>{' '}
      <span className="whitespace-nowrap">剩 {Math.max(0, limit - used)}</span>
    </span>
  </span>
)
