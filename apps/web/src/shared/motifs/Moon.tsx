import { useId, useLayoutEffect, useRef } from 'react'
import { prefersReducedMotion } from '../ui/motion/useReducedMotionSafe'

interface Props {
  fill: number
  size?: number
  orbit?: number
}

const WAX_MS = 900

function phasePath(fill: number) {
  const bulge = Math.abs(1 - 2 * fill) * 17
  return `M0 -17A17 17 0 0 1 0 17A${bulge} 17 0 0 ${fill < 0.5 ? 0 : 1} 0 -17Z`
}

export function Moon({ fill, size, orbit = 0 }: Props) {
  const light = useId()
  const pathRef = useRef<SVGPathElement>(null)
  const shown = useRef(fill)

  useLayoutEffect(() => {
    const from = shown.current
    shown.current = fill
    if (from === fill || prefersReducedMotion()) return
    const startedAt = performance.now()
    let frame = 0
    const step = (now: number) => {
      const t = Math.min(Math.max((now - startedAt) / WAX_MS, 0), 1)
      pathRef.current!.setAttribute('d', phasePath(from + (fill - from) * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(step)
    }
    step(startedAt)
    return () => cancelAnimationFrame(frame)
  }, [fill])

  return (
    <span className="moon" style={{ width: size }} aria-hidden="true">
      <svg viewBox="-18 -18 36 36">
        <radialGradient id={light} gradientUnits="userSpaceOnUse" cx="-5" cy="-6" r="26">
          <stop stopColor="#fff6dc" />
          <stop offset="0.55" stopColor="#f0cf85" />
          <stop offset="1" stopColor="#c99a49" />
        </radialGradient>
        <circle r="17" />
        <path ref={pathRef} d={phasePath(fill)} fill={`url(#${light})`} />
      </svg>
      {Array.from({ length: Math.min(orbit, 3) }, (_, i) => (
        <span key={i} className="moon-orbit" />
      ))}
    </span>
  )
}
