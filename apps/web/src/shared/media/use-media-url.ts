import { useCallback, useEffect, useState } from 'react'
import { useSession } from '../../stores/session'
import { loadMedia } from './media-cache'

export interface MediaUrl {
  src: string | null
  loading: boolean
  progress: number
  error: unknown
  retry: () => void
}

interface Result {
  url: string
  src: string | null
  error: unknown
}

export function useMediaUrl(url: string | null | undefined): MediaUrl {
  const viewer = useSession((state) => state.user?.id)
  const [attempt, setAttempt] = useState(0)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const driveUrl = url?.startsWith('drive://') ? url : null

  useEffect(() => {
    if (!driveUrl) return
    let cancelled = false
    let objectUrl: string | null = null
    const onProgress = (ratio: number) => {
      if (!cancelled) setProgress(ratio)
    }

    loadMedia(driveUrl, onProgress).then(
      (blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setResult({ url: driveUrl, src: objectUrl, error: null })
      },
      (error) => {
        if (!cancelled) setResult({ url: driveUrl, src: null, error })
      },
    )

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      setResult(null)
      setProgress(0)
    }
  }, [driveUrl, viewer, attempt])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])

  if (!driveUrl) return { src: url || null, loading: false, progress: 1, error: null, retry }
  const current = result?.url === driveUrl ? result : null
  return { src: current?.src ?? null, loading: !current, progress, error: current?.error ?? null, retry }
}
