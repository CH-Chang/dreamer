import { AudioPlayer } from './AudioPlayer'
import type { PreparedFile } from './prepare-file'

export function FilePreview({ file: { kind, previewUrl, name, seconds } }: { file: PreparedFile }) {
  if (kind === 'audio') return <AudioPlayer src={previewUrl} name={name} seconds={seconds} />
  return kind === 'video' ? (
    <video src={previewUrl} aria-label={name} controls playsInline preload="metadata" className="file-preview" />
  ) : (
    <img src={previewUrl} alt={name} className="file-preview" />
  )
}
