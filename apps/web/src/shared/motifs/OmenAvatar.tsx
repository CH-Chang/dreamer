import { useState } from 'react'
import { useMediaUrl } from '../media/use-media-url'
import { Omen } from './Omen'

interface Props {
  seed: string
  src?: string
  size?: number
  name: string
}

export function OmenAvatar({ seed, src, size = 28, name }: Props) {
  const picture = useMediaUrl(src)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  return (
    <span className="omen-avatar" style={{ width: size }} title={name} aria-hidden="true">
      {picture.src && picture.src !== failedSrc ? (
        <img
          src={picture.src}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(picture.src)}
        />
      ) : (
        <Omen seed={seed} />
      )}
    </span>
  )
}
