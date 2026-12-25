import { isNative } from './native'
import { NativeRecognition } from './native/speech-recognition'

const findRecognition = () =>
  isNative ? NativeRecognition : (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition

interface SpeechServiceCallbacks {
  onResult: (text: string) => void
  onInterim?: (text: string) => void
  onError?: (error: string) => void
  onEnd?: () => void
}

export class SpeechService {
  private static active: SpeechService | null = null

  private recognition: any | null = null
  private callbacks: SpeechServiceCallbacks

  static get isSupported(): boolean {
    return !!findRecognition()
  }

  constructor(callbacks: SpeechServiceCallbacks) {
    this.callbacks = callbacks
  }

  start(): void {
    const SpeechRecognition = findRecognition()
    if (!SpeechRecognition) return

    SpeechService.active?.stop()
    const recognition: any = new SpeechRecognition()
    recognition.lang = 'zh-TW'
    recognition.continuous = true
    recognition.interimResults = true
    recognition.maxAlternatives = 1

    recognition.onresult = (event: any) => {
      let finalText = ''
      let interimText = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) {
          finalText += result[0].transcript
        } else {
          interimText += result[0].transcript
        }
      }
      if (finalText) this.callbacks.onResult(finalText)
      if (interimText && this.callbacks.onInterim) {
        this.callbacks.onInterim(interimText)
      }
    }

    recognition.onerror = (event: any) => {
      if (event.error === 'no-speech' || this.recognition !== recognition) return
      this.fail(event.error)
    }

    recognition.onend = () => {
      if (this.recognition === recognition) this.listen()
    }

    this.recognition = recognition
    SpeechService.active = this
    this.listen()
  }

  stop(): void {
    const recognition = this.recognition
    if (!recognition) return
    this.recognition = null
    SpeechService.active = null
    recognition.stop()
    this.callbacks.onEnd?.()
  }

  private listen(): void {
    try {
      this.recognition.start()
    } catch {
      this.fail('start-failed')
    }
  }

  private fail(error: string): void {
    this.stop()
    this.callbacks.onError?.(error)
  }
}
