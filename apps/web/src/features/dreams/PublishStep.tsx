import type { DreamView } from '@dreamer/core'
import { useEffect, useRef, useState } from 'react'
import { tapFeedback } from '../../platform/native'
import { Letter } from '../../shared/motifs'
import { sceneBus } from '../../shared/scene'
import { DreamButton } from '../../shared/ui/motion'
import { prefersReducedMotion } from '../../shared/ui/motion/useReducedMotionSafe'
import { ErrorText } from '../../shared/ui/Notice'
import { useOverlay } from '../../shared/ui/use-overlay'
import { DreamOptions } from './DreamOptions'
import type { useDreamDraft } from './use-dream-draft'
import { WritingField } from './WritingField'

interface Props {
  draft: ReturnType<typeof useDreamDraft>
  onBack: () => void
  onSending: (sending: boolean) => void
  onSaved: (dream: DreamView) => void
}

export function PublishStep({ draft, onBack, onSending, onSaved }: Props) {
  const stepRef = useRef<HTMLElement>(null)
  const letterRef = useRef<HTMLDivElement>(null)
  // Saving empties the draft, so the letter keeps what it carries until it has left.
  const [sent, setSent] = useState<typeof draft | null>(null)
  const [leaving, setLeaving] = useState(false)
  const busy = sent !== null || draft.saving
  const { description, error, ...options } = sent ?? draft

  const saveLabel = options.visibility === 'private' ? '收進日記' : '發布'

  useOverlay(!busy, onBack)

  useEffect(() => {
    const step = stepRef.current!
    step.focus({ preventScroll: true })
    const { top, bottom } = step.getBoundingClientRect()
    if (top < 0 || bottom > innerHeight) {
      step.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    }
  }, [])

  const save = async () => {
    setSent({ ...draft, error: null })
    onSending(true)
    const dream = await draft.save()
    if (dream) {
      tapFeedback()
      if (letterRef.current) {
        setLeaving(true)
        await sceneBus.fly(letterRef.current.getBoundingClientRect(), dream.visibility)
      }
      onSaved(dream)
    } else {
      setSent(null)
    }
    onSending(false)
  }

  return (
    <section ref={stepRef} role="dialog" aria-label="發布夢境" tabIndex={-1} className="publish-step">
      {error ? (
        <WritingField value={description} onChange={(text) => draft.change({ description: text })} rows={4} />
      ) : (
        <div ref={letterRef} data-leaving={leaving ? options.visibility : undefined}>
          <Letter sealed={!leaving || options.visibility === 'private'}>{description.trim()}</Letter>
        </div>
      )}
      <fieldset disabled={busy} className="min-w-0">
        <DreamOptions options={options} onChange={draft.change} />
      </fieldset>
      <div className="publish-actions">
        <ErrorText>{error && `${error}。文字還在這裡，請再按一次「${saveLabel}」。`}</ErrorText>
        <DreamButton type="button" loading={busy} disabled={!busy && draft.isEmpty} onClick={save}>
          {saveLabel}
        </DreamButton>
        <DreamButton type="button" variant="quiet" onClick={onBack} disabled={busy}>
          再改一下
        </DreamButton>
      </div>
    </section>
  )
}
