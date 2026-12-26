import type { OmenKey } from '@dreamer/core'
import { useState } from 'react'
import { DreamButton } from '../../shared/ui/motion'
import { topicsFor } from './topics'

interface Props {
  omens: OmenKey[]
  isFirst: boolean
  onPick: (topic: string) => void
}

export function TopicHints({ omens, isFirst, onPick }: Props) {
  const [chosenTurn, setTurn] = useState<number | null>(null)
  const turn = chosenTurn ?? (isFirst ? 0 : null)

  if (turn === null) {
    return (
      <DreamButton type="button" variant="quiet" size="sm" onClick={() => setTurn(0)} className="justify-self-start">
        找話題
      </DreamButton>
    )
  }
  return (
    <div role="group" aria-label="話題" className="match-topics">
      {topicsFor(omens, turn).map((topic) => (
        <button key={topic} type="button" className="chip" onClick={() => onPick(topic)}>
          {topic}
        </button>
      ))}
      <button type="button" className="chip" onClick={() => setTurn(turn + 1)}>
        換一批
      </button>
    </div>
  )
}
