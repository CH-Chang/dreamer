import type { PointerEvent, ReactNode } from 'react'
import { prefersReducedMotion } from '../ui/motion/useReducedMotionSafe'
import { Eye } from './Eye'
import { Omen } from './Omen'

interface Props {
  front: ReactNode
  back?: ReactNode
  flipped: boolean
}

function tilt({ pointerType, clientX, clientY, currentTarget }: PointerEvent<HTMLElement>) {
  if (pointerType !== 'mouse' || prefersReducedMotion()) return
  const { left, top, width, height } = currentTarget.getBoundingClientRect()
  currentTarget.style.setProperty('--tilt-x', `${(0.5 - (clientY - top) / height) * 12}deg`)
  currentTarget.style.setProperty('--tilt-y', `${((clientX - left) / width - 0.5) * 16}deg`)
}

function level({ currentTarget }: PointerEvent<HTMLElement>) {
  currentTarget.style.removeProperty('--tilt-x')
  currentTarget.style.removeProperty('--tilt-y')
}

export const TarotCard = ({ front, back, flipped }: Props) => (
  <div className="tarot" data-flipped={flipped || undefined} onPointerMove={tilt} onPointerLeave={level}>
    <div className="tarot-turn">
      <div className="tarot-face" inert={flipped}>
        {front}
      </div>
      <div className="tarot-face tarot-back" inert={!flipped} data-mirrored>
        {back ?? (
          <>
            <Omen seed="夢貘" />
            <Eye className="tarot-eye" />
          </>
        )}
      </div>
    </div>
  </div>
)
