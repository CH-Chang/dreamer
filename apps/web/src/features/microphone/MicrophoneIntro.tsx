import { useBackLayer } from '../../platform/native'
import { finishIntroduction, requestMicrophone, useMicrophone } from '../../platform/native/microphone'
import { Plate } from '../../shared/engraving'
import { DreamButton } from '../../shared/ui/motion'
import { Phrases } from '../../shared/ui/Phrases'
import { useAction } from '../../shared/use-action'
import { useCapabilities } from '../../stores/connection'
import '../connection/connection.css'

const points = [
  '只在你按下麥克風時收音，離開 App 就會停。',
  '記夢時，手機的語音服務會把聲音轉成文字，通常由 Google 提供。夢貘只收到文字。',
]
const recordingPoint = '在私訊裡也能錄音，傳送前可以先聽。'

export default function MicrophoneIntro() {
  const isKnown = useMicrophone((state) => state.available !== null)
  const { social } = useCapabilities()
  const { run, busy } = useAction(() => requestMicrophone().finally(finishIntroduction))
  useBackLayer(isKnown, finishIntroduction)

  if (!isKnown) return null

  return (
    <main className="connection">
      <Plate picture={{ kind: 'sky' }} />
      <header className="grid gap-2">
        <h1 className="text-title">用說的記夢</h1>
        <p className="text-small text-fore-dim">
          <Phrases>半夢半醒時不想打字，按下麥克風就能把夢說出來。</Phrases>
        </p>
      </header>
      <div className="grid content-start gap-[inherit]">
        <ul className="rows">
          {(social ? [...points, recordingPoint] : points).map((point) => (
            <li key={point} className="py-4">
              <Phrases>{point}</Phrases>
            </li>
          ))}
        </ul>
        <div className="connection-next">
          <DreamButton type="button" loading={busy} onClick={() => run()}>
            允許使用麥克風
          </DreamButton>
          <DreamButton type="button" variant="quiet" disabled={busy} onClick={finishIntroduction}>
            之後再說
          </DreamButton>
        </div>
      </div>
    </main>
  )
}
