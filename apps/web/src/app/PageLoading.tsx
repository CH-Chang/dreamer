import { BakuMark } from '../shared/engraving'

export const PageLoading = () => (
  <div role="status" aria-label="載入中" className="flex min-h-[60dvh] items-center justify-center">
    <BakuMark className="page-waits w-20 text-accent" />
  </div>
)
