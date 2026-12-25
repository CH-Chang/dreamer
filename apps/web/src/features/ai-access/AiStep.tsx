import { useAiGuide } from '../../stores/ai-guide'
import { useConnection } from '../../stores/connection'
import { AiGuide } from './AiGuide'

export default function AiStep() {
  const leave = () => {
    useAiGuide.getState().finish()
    useConnection.setState({ aiOffered: true })
  }

  return (
    <main className="safe-x ai-step">
      <div className="panel ai-sheet">
        <header className="grid gap-2">
          <h1 className="font-serif text-title">AI 設定</h1>
          <p className="text-sm text-fore-dim">可以先略過，之後在設定裡再做。不用 AI 也能寫日記。</p>
        </header>
        <AiGuide doneLabel="前往日曆" onDone={leave} onSkip={leave} />
      </div>
    </main>
  )
}
