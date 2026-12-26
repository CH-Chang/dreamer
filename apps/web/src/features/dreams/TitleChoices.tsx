import type { DreamView } from '@dreamer/core'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useNameDream, useUpdateDream } from './use-dream'

export function TitleChoices({ dream }: { dream: DreamView }) {
  const update = useUpdateDream(dream.id)
  const naming = useNameDream(dream)
  const { title, title_candidates: candidates } = dream

  if (!candidates.length && title) return null

  return (
    <div>
      {candidates.length ? (
        <div role="group" aria-label="快速選標題" className="grid gap-2 md:flex md:flex-wrap">
          <span className="text-label md:w-full text-fore-dim">替這個夢取個名字</span>
          {candidates.map((candidate) => (
            <button
              key={candidate}
              type="button"
              aria-pressed={candidate === title}
              disabled={update.busy}
              onClick={() => update.run({ title: candidate, title_candidates: [] })}
              className="chip chip-outline"
            >
              {candidate}
            </button>
          ))}
        </div>
      ) : (
        <DreamButton type="button" variant="quiet" loading={naming.busy} onClick={naming.run}>
          請 AI 命名
        </DreamButton>
      )}
      <ErrorText>{update.error ?? naming.error}</ErrorText>
    </div>
  )
}
