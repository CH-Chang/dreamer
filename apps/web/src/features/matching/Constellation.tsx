import { memo, type CSSProperties } from 'react'
import { hashOf, seeded } from '../../shared/motifs/seed'

const SIDE = 6
const COUNT = SIDE * 2
const WIDTH = 200
const HEIGHT = 56
// Each side lights this many stars at a stage, until the two halves meet.
const LIT = [0, 1, 3, 5, 6]
const STAR = 'M0-5Q.7-.7 5 0Q.7.7 0 5Q-.7.7-5 0Q-.7-.7 0-5Z'

interface Props {
  seed: string
  stage: number
  joined?: boolean
  className?: string
}

function drawStars(seed: string) {
  const random = seeded(hashOf(seed))
  const step = (WIDTH - 20) / (COUNT - 1)
  return Array.from({ length: COUNT }, (_, index) => ({
    x: Math.round(10 + index * step + (random() - 0.5) * 7),
    y: Math.round(9 + random() * (HEIGHT - 18)),
    size: 0.8 + random() * 0.7,
  }))
}

const reachOf = (index: number) => Math.min(index, COUNT - 1 - index)

const turnOf = (index: number) => ({ '--turn': reachOf(index) }) as CSSProperties

export const Constellation = memo(function Constellation({ seed, stage, joined = false, className = '' }: Props) {
  const stars = drawStars(seed)
  const isLit = (index: number) => reachOf(index) < LIT[stage]
  const isLinked = (index: number) => (index === SIDE - 1 ? joined : isLit(index) && isLit(index + 1))

  return (
    <svg
      className={`constellation ${className}`}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      data-joined={joined || undefined}
      aria-hidden="true"
    >
      {stars.slice(1).map(({ x, y }, index) => (
        <path
          key={index}
          pathLength="1"
          d={`M${stars[index].x} ${stars[index].y}L${x} ${y}`}
          data-lit={isLinked(index) || undefined}
          style={turnOf(index)}
        />
      ))}
      {stars.map(({ x, y, size }, index) => (
        <g key={index} transform={`translate(${x} ${y}) scale(${size.toFixed(2)})`} style={turnOf(index)}>
          <circle r="1.4" />
          <g className="constellation-star" data-lit={isLit(index) || undefined}>
            <circle r="7" />
            <path d={STAR} />
          </g>
        </g>
      ))}
    </svg>
  )
})
