import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../shared/motifs'
import { IconButton } from '../../shared/ui/motion'
import { clockLength } from './format'
import { playAlone } from './playing-audio'

interface Props {
  src: string | null
  name: string
  seconds?: number
  onError?: () => void
}

export function AudioPlayer({ src, name, seconds = 0, onError }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [length, setLength] = useState(seconds)

  useEffect(() => {
    const audio = audioRef.current!
    return () => audio.pause()
  }, [])

  const follow = ({ currentTime, duration }: HTMLAudioElement) => {
    if (Number.isFinite(duration)) setTime(currentTime)
  }

  // Recordings may not tell their length until they were read to the end.
  const measure = (audio: HTMLAudioElement) => {
    if (audio.duration === Infinity) audio.currentTime = Number.MAX_SAFE_INTEGER
    else if (audio.duration) {
      setLength(audio.duration)
      if (audio.currentTime >= audio.duration) audio.currentTime = 0
    }
  }

  const toggle = () => {
    const audio = audioRef.current!
    if (audio.paused) audio.play().catch(() => undefined)
    else audio.pause()
  }

  return (
    <div className="audio-player">
      <audio
        ref={audioRef}
        src={src ?? undefined}
        preload="metadata"
        onLoadedMetadata={({ currentTarget }) => measure(currentTarget)}
        onDurationChange={({ currentTarget }) => measure(currentTarget)}
        onTimeUpdate={({ currentTarget }) => follow(currentTarget)}
        onPlay={({ currentTarget }) => {
          playAlone(currentTarget)
          setIsPlaying(true)
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={({ currentTarget }) => {
          currentTarget.currentTime = 0
        }}
        onError={src ? onError : undefined}
      />
      <IconButton label={`${isPlaying ? '暫停' : '播放'}${name}`} disabled={!src} onClick={toggle}>
        <Icon name={isPlaying ? 'pause' : 'play'} />
      </IconButton>
      <input
        type="range"
        aria-label={`${name}的播放位置`}
        aria-valuetext={clockLength(time)}
        min={0}
        max={length || 1}
        step={0.1}
        value={Math.min(time, length || 1)}
        disabled={!src}
        onChange={({ target }) => {
          audioRef.current!.currentTime = Number(target.value)
          setTime(Number(target.value))
        }}
      />
      <span className="text-label text-fore-dim tabular-nums">{clockLength(isPlaying || time ? time : length)}</span>
    </div>
  )
}
