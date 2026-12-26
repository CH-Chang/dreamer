import { useEffect, useRef, useState } from 'react'
import { isNative } from '../../platform/native'
import { requestMicrophone, useMicrophone } from '../../platform/native/microphone'
import { takeMicrophone } from '../../platform/microphone-use'
import { messageOf, NoticeError } from '../../shared/errors'
import { pauseAudio } from './playing-audio'
import { prepareRecording, type PreparedFile } from './prepare-file'

export const MAX_RECORDING_SECONDS = 300
const TICK_MS = 250

// AAC plays everywhere. Opus is for browsers that cannot write AAC.
const types = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']

export const canRecord = () => Boolean(navigator.mediaDevices?.getUserMedia) && 'MediaRecorder' in window

const refused = () =>
  new NoticeError(
    isNative ? '允許使用麥克風後才能錄音' : '麥克風權限被拒。請在瀏覽器的網站設定允許麥克風，再試一次。',
  )

const problems: Record<string, () => NoticeError> = {
  NotAllowedError: refused,
  NotFoundError: () => new NoticeError('找不到麥克風'),
  NotReadableError: () => new NoticeError('麥克風正在被其他程式使用'),
}

async function openMicrophone(): Promise<MediaStream> {
  if (isNative && useMicrophone.getState().permission !== 'granted' && !(await requestMicrophone())) throw refused()
  return navigator.mediaDevices.getUserMedia({ audio: true }).catch((error: DOMException) => {
    throw problems[error.name]?.() ?? new NoticeError('無法開始錄音，請再試一次')
  })
}

export function useRecorder(onRecorded: (file: PreparedFile) => void) {
  const [phase, setPhase] = useState<'idle' | 'starting' | 'recording'>('idle')
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const finish = useRef<((keep: boolean) => void) | null>(null)

  useEffect(() => () => finish.current?.(false), [])

  const start = async () => {
    if (finish.current) return
    pauseAudio()
    let isWanted = true
    let end = (_keep: boolean) => {
      isWanted = false
    }
    const close = (keep: boolean) => {
      if (finish.current !== close) return
      finish.current = null
      release()
      end(keep)
      setPhase('idle')
    }
    const release = takeMicrophone(() => close(true))
    finish.current = close
    setError(null)
    setSeconds(0)
    setPhase('starting')

    try {
      const stream = await openMicrophone()
      const stopTracks = () => stream.getTracks().forEach((track) => track.stop())
      if (!isWanted) return stopTracks()
      end = stopTracks
      const mimeType = types.find((type) => MediaRecorder.isTypeSupported(type))
      const recorder = new MediaRecorder(stream, { mimeType })
      const chunks: Blob[] = []
      const startedAt = performance.now()
      const elapsed = () => (performance.now() - startedAt) / 1000
      const onHidden = () => document.hidden && close(true)
      const ticking = setInterval(() => {
        setSeconds(Math.floor(elapsed()))
        if (elapsed() >= MAX_RECORDING_SECONDS) close(true)
      }, TICK_MS)

      recorder.ondataavailable = ({ data }) => chunks.push(data)
      recorder.onerror = () => close(true)
      stream.getAudioTracks()[0].onended = () => close(true)
      document.addEventListener('visibilitychange', onHidden)

      end = (keep) => {
        clearInterval(ticking)
        document.removeEventListener('visibilitychange', onHidden)
        const length = Math.min(MAX_RECORDING_SECONDS, Math.max(1, Math.round(elapsed())))
        recorder.onstop = () => {
          stopTracks()
          if (!keep) return
          const type = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0]
          try {
            onRecorded(prepareRecording(new Blob(chunks, { type }), type, length))
          } catch (failure) {
            setError(messageOf(failure))
          }
        }
        if (recorder.state === 'inactive') recorder.onstop(new Event('stop'))
        else recorder.stop()
      }
      recorder.start(1000)
      setPhase('recording')
    } catch (failure) {
      if (finish.current === close) {
        close(false)
        setError(failure instanceof NoticeError ? failure.message : '無法開始錄音，請再試一次')
      }
    }
  }

  return {
    phase,
    seconds,
    error,
    start,
    stop: () => finish.current?.(true),
    cancel: () => finish.current?.(false),
  }
}
