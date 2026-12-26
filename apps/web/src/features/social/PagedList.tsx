import type { ReactNode } from 'react'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText, LoadError } from '../../shared/ui/Notice'
import { Skeleton } from '../../shared/ui/Skeleton'
import type { Pages } from './use-pages'

interface Props<T> {
  label: string
  pages: Pages<T>
  empty: ReactNode
  children: (item: T) => ReactNode
}

export function PagedList<T>({ label, pages: { items, nextCursor, error, reload, more }, empty, children }: Props<T>) {
  if (!items) return error ? <LoadError error={error} onRetry={reload} /> : <RowsLoading />
  if (!items.length && !nextCursor) return empty

  return (
    <div className="grid gap-4">
      {items.length > 0 && <ul aria-label={label}>{items.map(children)}</ul>}
      <ErrorText>{more.error}</ErrorText>
      {nextCursor && (
        <DreamButton
          type="button"
          variant="ghost"
          loading={more.busy}
          onClick={() => more.run(nextCursor)}
          className="justify-self-center"
        >
          看更多
        </DreamButton>
      )}
    </div>
  )
}

const RowsLoading = () => (
  <div role="status" aria-label="載入中" className="grid gap-4 py-3">
    {[1, 2, 3].map((row) => (
      <div key={row} className="flex items-center gap-3">
        <Skeleton decorative className="size-11 flex-none rounded-full" />
        <Skeleton decorative className="h-4 w-32" />
      </div>
    ))}
  </div>
)
