import type { MessageView } from '@dreamer/core'
import { clockTime } from '../../shared/dates'
import { Icon } from '../../shared/motifs'
import { DreamButton, IconButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { AttachmentView } from './AttachmentView'
import { FilePreview } from './FilePreview'
import { MessageText } from './MessageText'
import { OnceCover, OncePhoto } from './OncePhoto'
import { cancelUpload, discardMessage, retryMessage, type Outgoing } from './outbox'

interface Props {
  handle: string
  message: MessageView
  isRead: boolean
  withLinks: boolean
  onOptions: (message: MessageView) => void
}

export function MessageItem({ handle, message, isRead, withLinks, onOptions }: Props) {
  const { text, attachment, is_mine, created_at } = message

  return (
    <li className="message" data-mine={is_mine || undefined}>
      <div className="message-bubble">
        <span className="sr-only">{is_mine ? '你說' : '對方說'}</span>
        {attachment &&
          (attachment.once ? (
            <OncePhoto message={message} state={attachment.once} handle={handle} />
          ) : (
            <AttachmentView attachment={attachment} />
          ))}
        {text && <MessageText text={text} withLinks={withLinks} />}
      </div>
      <IconButton label="訊息選項" className="message-more" onClick={() => onOptions(message)}>
        <Icon name="more" />
      </IconButton>
      <p className="message-meta">
        <time dateTime={created_at}>{clockTime(created_at)}</time>
        {isRead && <span>已讀</span>}
      </p>
    </li>
  )
}

export function OutgoingItem({ outgoing, withLinks }: { outgoing: Outgoing; withLinks: boolean }) {
  const { clientId, text, file, phase, progress, error } = outgoing
  const retry = useAction(retryMessage)
  const percent = Math.round(progress * 100)

  return (
    <li className="message" data-mine>
      <div className="message-bubble" data-pending={phase !== 'failed' || undefined}>
        <span className="sr-only">你說</span>
        {file?.once ? (
          <div className="once">
            <OnceCover isSealed line="送出後你也不能再看" />
          </div>
        ) : (
          file && <FilePreview file={file} />
        )}
        {text && <MessageText text={text} withLinks={withLinks} />}
      </div>
      <div className="message-meta">
        {phase === 'uploading' && (
          <>
            <progress value={progress} max={1} aria-label="上傳進度" />
            <span className="tabular-nums">{percent}%</span>
            <DreamButton type="button" variant="quiet" size="sm" onClick={() => cancelUpload(clientId)}>
              取消
            </DreamButton>
          </>
        )}
        {phase === 'sending' && '傳送中'}
        {phase === 'failed' && (
          <>
            <ErrorText>{retry.error ?? error ?? '沒有送出'}</ErrorText>
            <DreamButton type="button" variant="quiet" size="sm" loading={retry.busy} onClick={() => retry.run(outgoing)}>
              重試
            </DreamButton>
            <DreamButton type="button" variant="quiet" size="sm" onClick={() => discardMessage(outgoing)}>
              移除
            </DreamButton>
          </>
        )}
      </div>
    </li>
  )
}
