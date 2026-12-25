interface SkeletonProps {
  className?: string
  variant?: 'light' | 'dark'
  decorative?: boolean
}

export function Skeleton({ className = '', variant = 'light', decorative = false }: SkeletonProps) {
  return (
    <div
      {...(decorative ? { 'aria-hidden': true } : { role: 'status', 'aria-label': '載入中' })}
      className={`shimmer relative overflow-hidden rounded-control ${
        variant === 'dark' ? 'bg-ground-800/80' : 'bg-ground-700/60'
      } ${className}`}
    />
  )
}

export function DreamDetailSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="載入夢境詳情中">
      <div className="flex items-center justify-between">
        <Skeleton decorative className="h-4 w-20" />
        <Skeleton decorative className="h-4 w-24" />
      </div>

      <div className="space-y-3">
        <Skeleton decorative className="h-3 w-28" />
        <Skeleton decorative className="h-7 w-3/4" />
        <div className="flex gap-2 pt-1">
          <Skeleton decorative className="h-4 w-14 rounded-full" />
          <Skeleton decorative className="h-4 w-16 rounded-full" />
        </div>
      </div>

      <div className="space-y-2.5 pt-2">
        <Skeleton decorative className="h-3.5 w-full" />
        <Skeleton decorative className="h-3.5 w-11/12" />
        <Skeleton decorative className="h-3.5 w-4/5" />
        <Skeleton decorative className="h-3.5 w-5/6" />
      </div>

      <div className="pt-4">
        <MediaFeedSkeleton />
      </div>
    </div>
  )
}

export function MediaFeedSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="載入媒體中">
      <div className="flex items-center justify-between">
        <Skeleton decorative className="h-3.5 w-12" />
        <Skeleton decorative className="h-7 w-20" />
      </div>
      <div className="aspect-square overflow-hidden rounded-control">
        <Skeleton decorative className="w-full h-full" />
      </div>
    </div>
  )
}

export function CommentListSkeleton() {
  return (
    <div className="space-y-4 py-2" role="status" aria-label="載入留言中">
      {[1, 2].map((i) => (
        <div key={i} className="flex items-start gap-2.5">
          <Skeleton decorative className="w-7 h-7 rounded-full shrink-0" />
          <div className="flex-1 space-y-1.5">
            <div className="flex items-center gap-2">
              <Skeleton decorative className="h-3 w-16" />
              <Skeleton decorative className="h-2.5 w-12" />
            </div>
            <Skeleton decorative className="h-3 w-4/5" />
            <Skeleton decorative className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function SearchListSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="搜尋夢境中">
      {[1, 2, 3].map((i) => (
        <div key={i} className="panel space-y-3 p-5">
          <Skeleton decorative className="h-3 w-24" />
          <Skeleton decorative className="h-5 w-2/3" />
          <Skeleton decorative className="h-3.5 w-full" />
          <Skeleton decorative className="h-3.5 w-4/5" />
        </div>
      ))}
    </div>
  )
}

export function FeedSkeleton() {
  return (
    <div className="safe-x pad-dock flex h-full flex-col justify-end" role="status" aria-label="載入探索牆中">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center gap-3">
          <Skeleton decorative variant="dark" className="w-10 h-10 rounded-full shrink-0" />
          <div className="space-y-1.5">
            <Skeleton decorative variant="dark" className="h-3.5 w-24" />
            <Skeleton decorative variant="dark" className="h-2.5 w-16" />
          </div>
        </div>
        <Skeleton decorative variant="dark" className="h-6 w-3/4" />
        <div className="space-y-2">
          <Skeleton decorative variant="dark" className="h-3.5 w-full" />
          <Skeleton decorative variant="dark" className="h-3.5 w-5/6" />
        </div>
      </div>
    </div>
  )
}
