import { requestMicrophone, useMicrophone } from './microphone'
import type { SpeechEnd, SpeechResult } from './speech-plugin'

type Alternatives = { transcript: string }[] & { isFinal: boolean }

const sessions = new Map<number, NativeRecognition>()
let lastSession = 0
let listening: Promise<unknown> | undefined

async function loadSpeech() {
  const { Speech } = await import('./speech-plugin')
  await (listening ??= Promise.all([
    Speech.addListener('result', (result) => sessions.get(result.session)?.receive(result)),
    Speech.addListener('end', (end) => sessions.get(end.session)?.finish(end)),
  ]))
  return { Speech }
}

export class NativeRecognition {
  lang = ''
  onresult?: (event: { resultIndex: number; results: Alternatives[] }) => void
  onerror?: (event: { error: string }) => void
  onend?: () => void

  private session = 0

  start(): void {
    const session = ++lastSession
    this.session = session
    void this.open(session).catch(() => this.finish({ session, error: 'start-failed' }))
  }

  // The last words arrive after this, so the session stays known until it ends.
  stop(): void {
    const isOpen = sessions.has(this.session)
    this.session = 0
    if (isOpen) void loadSpeech().then(({ Speech }) => Speech.stop())
  }

  receive({ text, isFinal }: SpeechResult): void {
    this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal })] })
  }

  finish({ session, error }: SpeechEnd): void {
    sessions.delete(session)
    if (error) this.onerror?.({ error })
    this.onend?.()
  }

  private async open(session: number): Promise<void> {
    const isAllowed = useMicrophone.getState().permission === 'granted' || (await requestMicrophone())
    const { Speech } = await loadSpeech()
    if (this.session !== session) return
    if (!isAllowed) return this.finish({ session, error: 'not-allowed' })
    sessions.set(session, this)
    await Speech.start({ session, language: this.lang })
  }
}
