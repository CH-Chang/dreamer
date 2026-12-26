import { DomainError, type MessageView, type OnceState } from '@dreamer/core'
import { useEffect } from 'react'
import { messageOf } from '../../shared/errors'
import { Moon } from '../../shared/motifs'
import { DreamPulse } from '../../shared/ui/DreamPulse'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { onceName } from './format'
import { cleanPhotosLater } from './spent-photos'
import { useOncePhoto } from './use-once-photo'

const sentLines: Record<OnceState, string> = {
  waiting: '對方還沒打開',
  opened: '對方看過了',
  expired: '過期了，對方沒有打開',
}

const receivedLines: Record<OnceState, string> = {
  waiting: '點一下打開',
  opened: '你看過了',
  expired: '已經過期',
}

export const OnceCover = ({ isSealed, line }: { isSealed: boolean; line: string }) => (
  <>
    <span className="once-moon">
      <Moon fill={isSealed ? 1 : 0.06} />
      {isSealed && (
        <svg viewBox="-18 -18 36 36" aria-hidden="true">
          <path d="M-16.6 4q8 -7 16.6 -3t16.6 -4M-9 14.6q3 -9 9 -13.6t7 -16" />
          <rect x="-3" y="-2" width="6" height="6" rx="0.8" transform="rotate(38 0 1)" />
        </svg>
      )}
    </span>
    <span className="once-text">
      <strong>{onceName}</strong>
      <span>{line}</span>
    </span>
  </>
)

interface Props {
  message: MessageView
  state: OnceState
  handle: string
}

export const OncePhoto = ({ message, state, handle }: Props) =>
  message.is_mine ? <SentPhoto state={state} /> : <ReceivedPhoto id={message.id} state={state} handle={handle} />

function SentPhoto({ state }: { state: OnceState }) {
  useEffect(() => {
    if (state === 'opened') cleanPhotosLater()
  }, [state])

  return (
    <div className="once">
      <OnceCover isSealed={state === 'waiting'} line={sentLines[state]} />
    </div>
  )
}

function ReceivedPhoto({ id, state, handle }: { id: string; state: OnceState; handle: string }) {
  const { view, isShown, ask, open, close, onBroken } = useOncePhoto(id, handle)
  const isSealed = state === 'waiting'

  return (
    <>
      <button type="button" aria-disabled={!isSealed || undefined} onClick={() => isSealed && ask()} className="once ink">
        <OnceCover isSealed={isSealed} line={receivedLines[state]} />
      </button>
      <Dialog
        open={isShown}
        onClose={close}
        title={onceName}
        className="h-dvh max-h-none! w-screen max-w-none! shrink-0 rounded-none! pt-[env(safe-area-inset-top)]"
      >
        <div className="message-stage">
          {view.phase === 'sealed' && (
            <div className="once-note">
              <Moon fill={1} size={96} />
              <p>打開後只能看這一次。關掉或離開這個畫面，照片就會消失。</p>
              <DreamButton type="button" onClick={open}>
                打開照片
              </DreamButton>
            </div>
          )}
          {view.phase === 'loading' && <DreamPulse text="正在打開照片" />}
          {(view.phase === 'open' || view.phase === 'leaving') && (
            <img
              src={view.src}
              alt={onceName}
              draggable={false}
              data-leaving={view.phase === 'leaving' || undefined}
              onContextMenu={(event) => event.preventDefault()}
              onError={onBroken}
              className="once-photo"
            />
          )}
          {view.phase === 'failed' && (
            <div role="alert" className="once-note">
              <p>{messageOf(view.error)}</p>
              {!(view.error instanceof DomainError) && (
                <DreamButton type="button" variant="ghost" onClick={open}>
                  重試
                </DreamButton>
              )}
            </div>
          )}
        </div>
        <p role="status" className="sr-only">
          {view.phase === 'loading' && '正在打開照片'}
          {view.phase === 'open' && '照片打開了'}
        </p>
      </Dialog>
    </>
  )
}
