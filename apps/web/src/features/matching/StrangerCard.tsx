import type { MatchDay, Stranger } from '@dreamer/core'
import { useRef, type CSSProperties } from 'react'
import { Omen } from '../../shared/motifs'
import { DreamButton } from '../../shared/ui/motion'
import { prefersReducedMotion } from '../../shared/ui/motion/useReducedMotionSafe'
import { ErrorText } from '../../shared/ui/Notice'
import { Facts } from './Facts'
import { likenessNames } from './names'
import { Omens } from './Omens'
import { useStranger } from './use-matching'

interface Props {
  stranger: Stranger | MatchDay['suggestions'][number]
  index: number
  count: number
  onChat: (code: string) => void
}

export function StrangerCard({ stranger, index, count, onChat }: Props) {
  const { alias, seed, likeness, omens } = stranger
  const cardRef = useRef<HTMLLIElement>(null)
  const showNext = () =>
    cardRef.current?.nextElementSibling?.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'nearest',
      inline: 'center',
    })
  const { invite, skip, accept, decline } = useStranger(stranger, onChat, showNext)
  const isInvitation = !('state' in stranger)
  const [yes, no] = isInvitation ? [accept, decline] : [invite, skip]
  const [yesLabel, noLabel] = isInvitation ? ['接受', '婉拒'] : ['想聊聊', '略過']
  const isBusy = yes.busy || no.busy

  return (
    <li ref={cardRef} className="stranger" style={{ '--turn': index } as CSSProperties}>
      <Omen seed={seed} className="stranger-seal" />
      <div className="grid min-w-0 content-start gap-1">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-head wrap-anywhere">{alias}</h3>
          {count > 1 && (
            <p className="flex-none text-small text-fore-dim tabular-nums">
              {index + 1} / {count}
            </p>
          )}
        </div>
        <p className="text-accent">{likenessNames[likeness]}</p>
        <p className="text-small text-fore-dim stranger-facts">
          <Facts stranger={stranger} />
        </p>
      </div>
      <Omens label="都夢見過" omens={omens} />
      <div className="stranger-foot">
        {!isInvitation && stranger.state === 'invited' ? (
          <p role="status" className="text-fore-dim">
            已邀請，等對方回應
          </p>
        ) : (
          <div className="flex gap-2 max-sm:*:flex-1">
            <DreamButton
              type="button"
              variant="ghost"
              loading={yes.busy}
              disabled={isBusy}
              aria-label={`${yesLabel} ${alias}`}
              onClick={yes.run}
            >
              {yesLabel}
            </DreamButton>
            <DreamButton
              type="button"
              variant="quiet"
              loading={no.busy}
              disabled={isBusy}
              aria-label={`${noLabel} ${alias}`}
              onClick={no.run}
            >
              {noLabel}
            </DreamButton>
          </div>
        )}
        <ErrorText>{yes.error ?? no.error}</ErrorText>
      </div>
    </li>
  )
}
