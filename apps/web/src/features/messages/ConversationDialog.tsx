import type { MessageView, PublicAuthor } from '@dreamer/core'
import { useState } from 'react'
import { deleteMedia } from '../../app/drive-files'
import { authorize, driveScope } from '../../app/google-access'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { forgetConversation, forgetMessage } from '../../stores/messages'
import { gateway } from '../../stores/session'
import { BlockForm } from '../social/BlockDialog'
import { ReportForm } from '../social/ReportDialog'

export type Step = 'person' | 'message' | 'clear' | 'unsend' | 'block' | 'report-person' | 'report-message'

interface Props {
  person: PublicAuthor
  isKnown: boolean
  message: MessageView | null
  step: Step | null
  onStep: (step: Step | null) => void
  onLeave: () => void
  onNotice: (notice: string) => void
}

const titles: Record<Step, string> = {
  person: '對話選項',
  message: '訊息選項',
  clear: '刪除對話',
  unsend: '收回訊息',
  block: '封鎖',
  'report-person': '檢舉',
  'report-message': '檢舉訊息',
}

export function ConversationDialog({ person, isKnown, message, step, onStep, onLeave, onNotice }: Props) {
  // The content stays while the dialog leaves the screen.
  const [shown, setShown] = useState<Step>('person')
  if (step && step !== shown) setShown(step)
  const { handle } = person
  const close = () => onStep(null)

  const clear = async () => {
    await gateway().messages.clear(handle)
    forgetConversation(handle)
    onLeave()
  }

  const unsend = async ({ id, attachment }: MessageView) => {
    // The window of Google may open only right after the click.
    const canDelete = attachment
      ? await authorize(driveScope).then(
          () => true,
          () => false,
        )
      : true
    await gateway().messages.unsend(id)
    forgetMessage(handle, id)
    close()
    if (!canDelete) onNotice('訊息已收回，檔案還在你的雲端硬碟')
    else if (attachment) await deleteMedia(attachment.url)
  }

  return (
    <Dialog open={step !== null} onClose={close} title={titles[shown]} className="sm:max-w-sm">
      {shown === 'person' && (
        <Choices
          choices={[
            ['刪除對話', () => onStep('clear')],
            ...(isKnown
              ? ([
                  ['封鎖', () => onStep('block')],
                  ['檢舉', () => onStep('report-person')],
                ] as Choice[])
              : []),
          ]}
        />
      )}
      {shown === 'message' && message && (
        <Choices
          choices={[
            ...(message.text
              ? ([
                  [
                    '複製文字',
                    () => {
                      close()
                      navigator.clipboard.writeText(message.text).then(
                        () => onNotice('已複製'),
                        () => onNotice('無法複製，請長按文字選取'),
                      )
                    },
                  ],
                ] as Choice[])
              : []),
            message.is_mine ? ['收回', () => onStep('unsend')] : ['檢舉', () => onStep('report-message')],
          ]}
        />
      )}
      {shown === 'clear' && (
        <Confirm
          text="這個對話只會從你這裡消失，對方還看得到。"
          action="刪除"
          onConfirm={clear}
          onCancel={close}
        />
      )}
      {shown === 'unsend' && message && (
        <Confirm
          text={
            message.attachment
              ? '你們都不會再看到這則訊息，雲端硬碟裡的檔案也會刪除。'
              : '你們都不會再看到這則訊息。'
          }
          action="收回"
          onConfirm={() => unsend(message)}
          onCancel={close}
        />
      )}
      {shown === 'block' && <BlockForm handle={handle} onClose={close} />}
      {shown === 'report-person' && <ReportForm type="user" target={handle} onClose={close} />}
      {shown === 'report-message' && message && (
        <ReportForm type="message" target={message.id} onClose={close} />
      )}
    </Dialog>
  )
}

type Choice = [label: string, choose: () => void]

const Choices = ({ choices }: { choices: Choice[] }) => (
  <ul className="-mx-3">
    {choices.map(([label, choose], index) => (
      <li key={label}>
        <button
          type="button"
          className="menu-item w-full hover:bg-ground-700 hover:text-accent-bright"
          onClick={choose}
          autoFocus={index === 0}
        >
          {label}
        </button>
      </li>
    ))}
  </ul>
)

interface ConfirmProps {
  text: string
  action: string
  onConfirm: () => Promise<void>
  onCancel: () => void
}

function Confirm({ text, action, onConfirm, onCancel }: ConfirmProps) {
  const { run, busy, error } = useAction(onConfirm)

  return (
    <>
      <p className="text-fore-dim">{text}</p>
      <ErrorText>{error}</ErrorText>
      <div className="mt-6 flex justify-end gap-3 max-sm:*:flex-1">
        <DreamButton type="button" variant="quiet" onClick={onCancel} autoFocus>
          取消
        </DreamButton>
        <DreamButton type="button" variant="danger" loading={busy} onClick={run}>
          {action}
        </DreamButton>
      </div>
    </>
  )
}
