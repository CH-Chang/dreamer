import { useEffect, useRef } from 'react'

export function Eye({ className = '' }: { className?: string }) {
  const eyeRef = useRef<SVGSVGElement>(null)
  const gazeRef = useRef<SVGGElement>(null)

  useEffect(() => {
    const follow = ({ clientX, clientY }: PointerEvent) => {
      const eye = eyeRef.current!
      const { left, top, width, height } = eye.getBoundingClientRect()
      const flip = eye.closest('[data-mirrored]') ? -1 : 1
      const angle = Math.atan2(clientY - top - height / 2, clientX - left - width / 2)
      gazeRef.current!.setAttribute(
        'transform',
        `translate(${(Math.cos(angle) * 13 * flip).toFixed(1)} ${(Math.sin(angle) * 5).toFixed(1)})`,
      )
    }
    addEventListener('pointermove', follow, { passive: true })
    return () => removeEventListener('pointermove', follow)
  }, [])

  return (
    <svg ref={eyeRef} className={className} viewBox="-50 -30 100 60" aria-hidden="true">
      <g className="eyelid">
        <path d="M-48 4Q-20 -28 6 -26Q32 -24 48 -8Q30 22 0 22Q-28 22 -48 4Z" fill="var(--color-ground-950)" stroke="var(--color-accent)" strokeWidth="2" />
        <g ref={gazeRef}>
          <circle r="19" cy="-2" fill="var(--iris)" stroke="var(--color-calm)" strokeWidth="4" />
          <path d="M0 -19Q7 -2 0 15Q-7 -2 0 -19Z" fill="var(--pupil)" />
          <circle cx="6" cy="-10" r="3" fill="#fff" />
        </g>
      </g>
    </svg>
  )
}
