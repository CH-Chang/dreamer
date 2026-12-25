import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { SpeechService } from '../../platform/speech'
import { Icon } from '../motifs'
import { IconButton } from './motion'

interface Props {
  onTranscript: (text: string) => void
  disabled?: boolean
}

const ERRORS: Record<string, string> = {
  'not-allowed': '麥克風權限被拒',
  'service-not-allowed': '麥克風權限被拒',
  'audio-capture': '找不到麥克風',
  network: '網路不穩，無法辨識語音',
}

export function MicButton({ onTranscript, disabled }: Props) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const serviceRef = useRef<SpeechService | null>(null)
  const onTranscriptRef = useRef(onTranscript)

  const stop = () => {
    const service = serviceRef.current
    serviceRef.current = null
    service?.stop()
    setListening(false)
  }

  useEffect(() => {
    onTranscriptRef.current = onTranscript
  }, [onTranscript])

  const stopWhenDisabled = useEffectEvent(stop)
  useEffect(() => {
    if (disabled) stopWhenDisabled()
  }, [disabled])

  useEffect(
    () => () => {
      serviceRef.current?.stop()
      serviceRef.current = null
    },
    [],
  )

  const start = () => {
    serviceRef.current?.stop()
    setError(null)
    const service: SpeechService = new SpeechService({
      onResult: (text) => onTranscriptRef.current(text),
      onError: (code) => {
        if (serviceRef.current !== service) return
        setError(ERRORS[code] ?? '語音輸入中斷，請再試一次')
        setListening(false)
      },
      onEnd: () => {
        if (serviceRef.current === service) setListening(false)
      },
    })
    serviceRef.current = service
    setListening(true)
    service.start()
  }

  if (!SpeechService.isSupported) return null

  return (
    <div className="relative">
      <IconButton
        label={listening ? '停止錄音' : '開始語音輸入'}
        aria-pressed={listening}
        onClick={listening ? stop : start}
        disabled={disabled}
        className={listening ? 'text-warn ring-1 ring-warn' : ''}
      >
        <Icon name="mic" />
      </IconButton>
      {error && (
        <p
          role="alert"
          className="absolute top-full right-0 z-10 mt-2 whitespace-nowrap rounded-control border border-line bg-ground-900 px-3 py-1.5 text-label text-warn"
        >
          {error}
        </p>
      )}
    </div>
  )
}
