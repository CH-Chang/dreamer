import type { ReactNode } from 'react'
import { DreamPulse } from '../../shared/ui/DreamPulse'
import { LoadError } from '../../shared/ui/Notice'
import { useMediaFile } from './use-media-file'

export interface MediaProps {
  src: string
  className: string
  onError: () => void
}

export function MediaFrame({ url, children }: { url: string; children: (media: MediaProps) => ReactNode }) {
  const { src, loadingText, error, onError, retry } = useMediaFile(url)

  if (error) return <LoadError error={error} onRetry={retry} />
  if (!src) return <DreamPulse text={loadingText} />
  return children({ src, className: 'max-h-full max-w-full object-contain', onError })
}
