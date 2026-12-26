import { Plate } from '../../shared/engraving'
import { PageHead } from '../../shared/ui/PageHead'
import { useAiGuide } from '../../stores/ai-guide'
import { useConnection } from '../../stores/connection'
import '../connection/connection.css'
import { AiGuide } from './AiGuide'

export default function AiStep() {
  const leave = () => {
    useAiGuide.getState().finish()
    useConnection.setState({ aiOffered: true })
  }

  return (
    <main className="connection">
      <Plate picture={{ kind: 'sky' }} />
      <PageHead title="AI 設定" note="可以先略過，之後在設定裡再做。不用 AI 也能寫日記。" />
      <AiGuide doneLabel="前往日曆" onDone={leave} onSkip={leave} />
    </main>
  )
}
