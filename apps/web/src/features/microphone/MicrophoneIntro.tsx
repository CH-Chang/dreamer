import { useBackLayer } from '../../platform/native'
import { finishIntroduction, requestMicrophone, useMicrophone } from '../../platform/native/microphone'
import { DreamButton } from '../../shared/ui/motion'
import { Phrases } from '../../shared/ui/Phrases'
import { useAction } from '../../shared/use-action'
import '../connection/connection.css'

const points = [
  '只在麥克風按鈕開著時聽，離開 App 就會停。',
  '手機的語音服務會把聲音轉成文字，通常由 Google 提供。夢貘只收到文字。',
]

export default function MicrophoneIntro() {
  const isKnown = useMicrophone((state) => state.available !== null)
  const { run, busy } = useAction(() => requestMicrophone().finally(finishIntroduction))
  useBackLayer(isKnown, finishIntroduction)

  if (!isKnown) return null

  return (
    <main className="connection">
      <header className="grid gap-2">
        <h1 className="font-serif text-title">用說的記夢</h1>
        <p className="text-sm text-fore-dim">
          <Phrases>半夢半醒時不想打字，按下麥克風就能把夢說出來。</Phrases>
        </p>
      </header>
      <div className="grid content-start gap-[inherit]">
        <ul className="grid max-w-[34rem] gap-3 text-sm">
          {points.map((point) => (
            <li key={point} className="border-l border-line pl-4">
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
