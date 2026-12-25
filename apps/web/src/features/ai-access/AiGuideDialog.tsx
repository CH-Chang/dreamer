import { Dialog } from '../../shared/ui/motion'
import { useAiGuide } from '../../stores/ai-guide'
import { AiGuide } from './AiGuide'

export default function AiGuideDialog() {
  const { isOpen, finish } = useAiGuide()

  return (
    <Dialog open={isOpen} onClose={() => useAiGuide.setState({ isOpen: false })} title="AI 設定">
      <AiGuide doneLabel="完成" onDone={finish} />
    </Dialog>
  )
}
