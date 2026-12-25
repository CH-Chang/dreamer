import { useState } from 'react'
import { NoticeError } from '../../shared/errors'
import { useMediaUrl } from '../../shared/media/use-media-url'

const unreadable = new NoticeError('無法顯示這個檔案，請重試')

export function useMediaFile(url: string) {
  const { src, progress, error, retry } = useMediaUrl(url)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  return {
    src,
    loadingText: `載入中${progress ? ` ${Math.round(progress * 100)}%` : ''}`,
    error: error ?? (src && src === failedSrc ? unreadable : null),
    onError: () => setFailedSrc(src),
    retry: () => {
      setFailedSrc(null)
      retry()
    },
  }
}
