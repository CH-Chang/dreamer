import { memo } from 'react'
import { hashOf, pointAt, seeded } from './seed'

function drawOmen(seed: string) {
  const random = seeded(hashOf(seed))
  const start = random() * 6.28
  const knots = Array.from({ length: 5 }, (_, i) => pointAt(start + i * (2.1 + random() * 0.9), 12 + random() * 18))
  const ticks = Array.from({ length: 13 }, (_, i) => {
    const angle = i * 0.483 + start
    return `M${pointAt(angle, 37)}L${pointAt(angle, i % 3 ? 39 : 43)}`
  })
  const arcs = `M${pointAt(start, 22)}A22 22 0 0 1 ${pointAt(start + 2.2, 22)}M${pointAt(start + 3, 26)}A26 26 0 0 1 ${pointAt(start + 4.4, 26)}`
  return { knots, lines: [`M${knots.join('L')}`, arcs, ticks.join('')] }
}

export const Omen = memo(function Omen({ seed, className = '' }: { seed: string; className?: string }) {
  const { knots, lines } = drawOmen(seed)
  return (
    <svg className={`omen ${className}`} viewBox="-50 -50 100 100" aria-hidden="true">
      <circle pathLength="1" r="46" />
      <circle pathLength="1" r="34" />
      {lines.map((line) => (
        <path key={line} pathLength="1" d={line} />
      ))}
      {knots.map((knot) => (
        <circle key={knot} pathLength="1" r="2.4" transform={`translate(${knot})`} />
      ))}
    </svg>
  )
})
