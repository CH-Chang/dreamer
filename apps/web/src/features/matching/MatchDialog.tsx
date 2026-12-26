import type { MatchChat, MessageView, ReportReason } from '@dreamer/core'
import { useState } from 'react'
import { refreshResources } from '../../shared/resource'
import { Dialog } from '../../shared/ui/motion'
import { forgetConversation, matchKey, rememberChat } from '../../stores/messages'
import { gateway } from '../../stores/session'
import { copyChoice, type Choice } from '../messages/choices'
import { Choices, Confirm } from '../messages/DialogParts'
import { messageReportHint, ReportForm } from '../social/ReportDialog'
import { StarChart } from './StarChart'

export type MatchStep = 'stars' | 'chat' | 'message' | 'close' | 'block' | 'report-chat' | 'report-message'

interface Props {
  chat: MatchChat
  message: MessageView | null
  step: MatchStep | null
  onStep: (step: MatchStep | null) => void
  onLeave: () => void
  onNotice: (notice: string) => void
}

const titles: Record<MatchStep, string> = {
  stars: '星圖',
  chat: '聊天選項',
  message: '訊息選項',
  close: '結束聊天',
  block: '封鎖',
  'report-chat': '檢舉',
  'report-message': '檢舉訊息',
}

export function MatchDialog({ chat, message, step, onStep, onLeave, onNotice }: Props) {
  // The content stays while the dialog leaves the screen.
  const [shown, setShown] = useState<MatchStep>('stars')
  if (step && step !== shown) setShown(step)
  const { code, state } = chat
  const close = () => onStep(null)

  const end = async () => {
    await gateway().matching.close(code)
    rememberChat({ ...chat, state: 'closed' })
    close()
  }

  const block = async () => {
    await gateway().matching.block(code)
    forgetConversation(matchKey(code))
    refreshResources('social/blocked', 'matching/')
    onLeave()
  }

  const report = (messageId: string | null) => (reason: ReportReason, note: string) =>
    gateway().matching.report({ code, messageId, reason, note })

  return (
    <Dialog
      open={step !== null}
      onClose={close}
      title={titles[shown]}
      className={shown === 'stars' ? undefined : 'sm:max-w-sm'}
    >
      {shown === 'stars' && <StarChart chat={chat} />}
      {shown === 'chat' && (
        <Choices
          choices={[
            ...(state === 'open' ? [['結束聊天', () => onStep('close')] as Choice] : []),
            ['封鎖', () => onStep('block')],
            ['檢舉', () => onStep('report-chat')],
          ]}
        />
      )}
      {shown === 'message' && message && (
        <Choices
          choices={[
            copyChoice(message.text, onNotice, close),
            ...(message.is_mine ? [] : [['檢舉', () => onStep('report-message')] as Choice]),
          ]}
        />
      )}
      {shown === 'close' && (
        <Confirm
          text="結束後，你們都不能再傳訊息，也不會知道彼此是誰。"
          action="結束"
          onConfirm={end}
          onCancel={close}
        />
      )}
      {shown === 'block' && (
        <Confirm
          text="聊天會結束，夢友不會再讓你們遇見。你不會知道對方是誰，所以還是可能看到彼此公開的夢和留言。對方不會收到通知。"
          action="封鎖"
          onConfirm={block}
          onCancel={close}
        />
      )}
      {shown === 'report-chat' && (
        <ReportForm
          hint="管理員會知道你們是誰，但看不到聊天內容。要附上內容，請從那則訊息檢舉。"
          onSend={report(null)}
          onClose={close}
        />
      )}
      {shown === 'report-message' && message && (
        <ReportForm hint={messageReportHint} onSend={report(message.id)} onClose={close} />
      )}
    </Dialog>
  )
}
