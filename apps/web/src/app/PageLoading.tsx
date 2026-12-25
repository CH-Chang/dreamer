import { Astrolabe, Moon } from '../shared/motifs'

export const PageLoading = () => (
  <div role="status" aria-label="載入中" className="flex min-h-[60dvh] items-center justify-center">
    <Astrolabe className="w-28">
      <Moon fill={0.3} size={28} orbit={1} />
    </Astrolabe>
  </div>
)
