import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { isNative } from '../../platform/native'
import { openMicrophoneSettings, useMicrophone } from '../../platform/native/microphone'
import { SpeechService } from '../../platform/speech'
import { Icon } from '../motifs'
import { DreamButton, IconButton } from './motion'

interface Props {
  onTranscript: (text: string) => void
  disabled?: boolean
}

const REFUSED = isNative
  ? '允許使用麥克風後才能語音輸入'
  : '麥克風權限被拒。請在瀏覽器的網站設定允許麥克風，再試一次。'

const ERRORS: Record<string, string> = {
  'not-allowed': REFUSED,
  'service-not-allowed': REFUSED,
  'language-not-supported': '手機的語音服務無法辨識中文，請在語音設定下載中文。',
  'audio-capture': '找不到麥克風',
  network: '網路不穩，無法辨識語音',
}

export function MicButton({ onTranscript, disabled }: Props) {
  const [listening, setListening] = useState(false)
  const { available, permission } = useMicrophone()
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
        setError(code)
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

  if (!SpeechService.isSupported || available === false) return null

  const isRefused = isNative && error === 'not-allowed'
  const isClosed = isRefused && permission === 'denied'

  return (
    <div className="relative">
      <IconButton
        label={listening ? '停止錄音' : '開始語音輸入'}
        aria-pressed={listening}
        onClick={listening ? stop : start}
        disabled={disabled}
        className={listening ? 'mic-live text-warn ring-1 ring-warn' : ''}
      >
        <Icon name="mic" />
      </IconButton>
      {error && !(isRefused && permission === 'granted') && (
        <div
          role="alert"
          className="absolute top-full right-0 z-10 mt-2 w-max max-w-64 rounded-control border border-line bg-ground-900 px-3 py-1.5 text-label text-warn"
        >
          <p>{isClosed ? '麥克風權限已關閉' : (ERRORS[error] ?? '語音輸入中斷，請再試一次')}</p>
          {isClosed && (
            <DreamButton type="button" variant="quiet" size="sm" onClick={openMicrophoneSettings}>
              開啟系統設定
            </DreamButton>
          )}
        </div>
      )}
    </div>
  )
}
