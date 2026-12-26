import type { MatchChat } from '@dreamer/core'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { setReveal } from './use-matching'

export function RevealRequest({ chat: { code, wantsReveal, otherWantsReveal } }: { chat: MatchChat }) {
  const { run, busy, error } = useAction(setReveal)

  return (
    <div role="group" aria-label="認出彼此" className="mail-request">
      <p role="status">
        {wantsReveal
          ? '已告訴對方。對方也按下後，你們就會看到彼此的名字和個人頁。'
          : `${otherWantsReveal ? '對方想認出你。' : ''}兩人都按下後，才會看到彼此的名字和個人頁。`}
      </p>
      <DreamButton
        type="button"
        size="sm"
        variant={wantsReveal ? 'ghost' : 'primary'}
        loading={busy}
        onClick={() => run(code, !wantsReveal)}
        className="md:justify-self-start"
      >
        {wantsReveal ? '收回' : '認出彼此'}
      </DreamButton>
      <ErrorText>{error}</ErrorText>
    </div>
  )
}
