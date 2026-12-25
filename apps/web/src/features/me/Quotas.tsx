import type { ArtworkKind } from '@dreamer/core'
import { LoadError } from '../../shared/ui/Notice'
import { Skeleton } from '../../shared/ui/Skeleton'
import { useUsage } from '../artworks/use-artworks'

export const Quotas = () => (
  <section
    aria-label="我的額度"
    className="grid gap-x-15 gap-y-1 border-y border-line py-3 text-label text-fore-dim md:grid-cols-2"
  >
    <Quota kind="comic" label="漫畫" />
    <Quota kind="video" label="影片" />
  </section>
)

function Quota({ kind, label }: { kind: ArtworkKind; label: string }) {
  const { data: usage, error, reload } = useUsage(kind)

  if (!usage) return error ? <LoadError error={error} onRetry={reload} /> : <Skeleton className="h-8" />
  return (
    <div className="grid min-h-8 grid-cols-[2.75rem_1fr_1fr] items-center gap-x-2">
      <span className="text-sm text-fore">{label}</span>
      <Period label="今天" used={usage.daily} limit={usage.daily_limit} />
      <Period label="本月" used={usage.monthly} limit={usage.monthly_limit} />
    </div>
  )
}

const Period = ({ label, used, limit }: { label: string; used: number; limit: number }) => (
  <span className="flex items-center gap-2 tabular-nums">
    <svg viewBox="0 0 24 24" aria-hidden="true" className="w-4.5 shrink-0 -rotate-90 fill-none">
      <circle cx="12" cy="12" r="10" strokeWidth="1.5" className="stroke-fore/20" />
      {used > 0 && limit > 0 && (
        <circle
          cx="12"
          cy="12"
          r="10"
          pathLength="1"
          strokeWidth="2.5"
          strokeDasharray={`${Math.min(used / limit, 1)} 1`}
          className="stroke-accent"
        />
      )}
    </svg>
    <span>
      {label}{' '}
      <b className="font-medium whitespace-nowrap text-fore">
        {used} / {limit}
      </b>{' '}
      <span className="whitespace-nowrap">剩 {Math.max(0, limit - used)}</span>
    </span>
  </span>
)
