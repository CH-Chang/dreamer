import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { seeded } from '../shared/motifs/seed'
import { useCalm } from '../shared/ui/motion'
import { useTheme } from '../stores/theme'

const LURED_MS = 5000
const herbs = [drawHerb(9, ['var(--straw)', 'var(--straw-warm)', 'var(--straw-deep)']), drawHerb(4, ['var(--moss)', 'var(--moss-warm)', 'var(--moss-deep)'])]
const mothCount = window.matchMedia?.('(pointer: coarse), (width < 48rem)').matches ? 2 : 4

const clamp = (value: number, reach: number) => Math.min(Math.max(value, -reach), reach)

function drawHerb(seed: number, colors: string[]) {
  const random = seeded(seed)
  return Array.from({ length: 5 }, (_, stem) => {
    const length = Math.round(190 + random() * 80)
    const leaves = Array.from({ length: 9 }, (_, leaf) => {
      const angle = leaf % 2 ? 40 + random() * 25 : 140 - random() * 25
      const y = 40 + (leaf * (length - 40)) / 9
      return {
        fill: colors[leaf % 3],
        transform: `translate(0 ${y.toFixed()}) rotate(${angle.toFixed()}) scale(${(0.7 + random() * 0.45).toFixed(2)})`,
      }
    })
    return { length, leaves, tip: colors[1], transform: `translate(60 70) rotate(${(2 - stem) * 9})` }
  })
}

const Herb = ({ stems }: { stems: ReturnType<typeof drawHerb> }) => (
  <div className="herb">
    <svg viewBox="0 0 120 350">
      <path d="M60 0V80M56 0Q64 34 60 72" stroke="#8d7a4c" strokeWidth="2" fill="none" />
      {stems.map(({ length, leaves, tip, transform }) => (
        <g key={transform} transform={transform}>
          <path d={`M0 0V${length}`} stroke="var(--stalk)" strokeWidth="2" />
          {leaves.map((leaf) => (
            <path key={leaf.transform} {...leaf} d="M0 0C10 -9 24 -9 34 0C24 9 10 9 0 0ZM0 0H30" stroke="var(--vein)" />
          ))}
          <circle cy={length} r="5" fill={tip} />
        </g>
      ))}
      <path d="M47 66q13 6 26 0M46 73q14 6 28 0M47 80q13 6 26 0" stroke="var(--color-accent-deep)" strokeWidth="3.5" fill="none" />
    </svg>
  </div>
)

const Moth = () => (
  <svg className="moth" viewBox="0 0 40 32">
    <g>
      <path d="M19 13C12 2 2 1 1 6C0 13 8 18 19 17ZM19 16C10 18 6 24 9 28C13 31 18 25 20 18Z" />
      <circle cx="9" cy="9" r="2.4" fill="var(--color-ground-950)" />
    </g>
    <g>
      <path d="M21 13C28 2 38 1 39 6C40 13 32 18 21 17ZM21 16C30 18 34 24 31 28C27 31 22 25 20 18Z" />
      <circle cx="31" cy="9" r="2.4" fill="var(--color-ground-950)" />
    </g>
    <path d="M20 8C22 12 22 20 20 25C18 20 18 12 20 8ZM20 9L16 3M20 9L24 3" stroke="#8d8468" />
  </svg>
)

const Butterfly = () => (
  <svg className="moth" data-day viewBox="0 0 40 32">
    <g>
      <path d="M19 15C17 5 9 0 3 1C0 6 5 15 19 17ZM19 16C9 16 5 21 8 26C10 28 11 27 12 31C16 28 19 23 20 18Z" />
      <path d="M18 15Q12 8 5 4M18 17Q12 19 10 25" stroke="var(--vein)" strokeWidth="0.7" fill="none" />
    </g>
    <g>
      <path d="M21 15C23 5 31 0 37 1C40 6 35 15 21 17ZM21 16C31 16 35 21 32 26C30 28 29 27 28 31C24 28 21 23 20 18Z" />
      <path d="M22 15Q28 8 35 4M22 17Q28 19 30 25" stroke="var(--vein)" strokeWidth="0.7" fill="none" />
    </g>
    <path d="M20 10C21 13 21 20 20 25C19 20 19 13 20 10ZM20 11Q18 6 15 4M20 11Q22 6 25 4" stroke="var(--vein)" fill="none" />
  </svg>
)

function animate(host: HTMLElement) {
  const moths = [...host.querySelectorAll<SVGElement>('.moth')].map((element, i) => ({
    element,
    x: innerWidth * (0.55 + i * 0.08),
    y: innerHeight * 0.2 + i * 40,
    vx: 0,
    vy: 0,
    phase: i * 2.4,
  }))
  const pointer = { x: 0, y: 0, seenAt: -LURED_MS }
  let frame = 0
  let last = 0
  let scrolled = scrollY
  let swing = 0
  let swingSpeed = 0
  let sway = ''

  const step = (now: number) => {
    frame = requestAnimationFrame(step)
    const dt = Math.min(Math.max(now - last, 0) / 1000, 0.05)
    const t = now / 1000
    last = now

    swingSpeed += (-swing * 38 - swingSpeed * 2.2) * dt + clamp(scrollY - scrolled, 80) * 0.12
    scrolled = scrollY
    swing = clamp(swing + swingSpeed * dt, 16)
    const nextSway = `${swing.toFixed(1)}deg`
    if (nextSway !== sway) {
      sway = nextSway
      host.style.setProperty('--sway', sway)
    }

    const drag = Math.exp(-2.6 * dt)
    moths.forEach((moth, i) => {
      const lured = i % 2 === 0 && now - pointer.seenAt < LURED_MS
      const spin = t * (0.9 + i * 0.23) + moth.phase
      const reach = lured ? 62 : 90 + 50 * Math.sin(t * 0.31 + moth.phase)
      const centerX = lured ? pointer.x : innerWidth * 0.7
      const centerY = lured ? pointer.y : innerHeight * 0.3
      const x = centerX + Math.cos(spin) * reach + Math.sin(t * 5.1 + moth.phase) * 26
      const y = centerY + Math.sin(spin * 1.3) * reach * 0.8 + Math.cos(t * 4.3 + moth.phase) * 26
      moth.vx = (moth.vx + (x - moth.x) * dt * 7) * drag
      moth.vy = (moth.vy + (y - moth.y) * dt * 7) * drag
      moth.x += moth.vx * dt
      moth.y += moth.vy * dt
      const turn = Math.atan2(moth.vy, moth.vx) * 57.3 + 90
      moth.element.style.transform = `translate(${moth.x.toFixed(1)}px, ${moth.y.toFixed(1)}px) rotate(${turn.toFixed()}deg)`
    })
  }

  const wake = () => {
    cancelAnimationFrame(frame)
    if (document.hidden) return
    last = performance.now()
    frame = requestAnimationFrame(step)
  }
  const follow = ({ clientX, clientY }: PointerEvent) => {
    pointer.x = clientX
    pointer.y = clientY
    pointer.seenAt = performance.now()
  }

  wake()
  document.addEventListener('visibilitychange', wake)
  addEventListener('pointermove', follow, { passive: true })
  return () => {
    cancelAnimationFrame(frame)
    document.removeEventListener('visibilitychange', wake)
    removeEventListener('pointermove', follow)
  }
}

export function Decor() {
  const onLanding = useLocation().pathname === '/'
  const isCalm = useCalm()
  const Flyer = useTheme(({ theme }) => theme) === 'light' ? Butterfly : Moth
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isCalm) return animate(hostRef.current!)
  }, [isCalm, Flyer])

  return (
    <div ref={hostRef} className="decor" data-tucked={!onLanding || undefined} aria-hidden="true">
      {herbs.map((stems, i) => (
        <Herb key={i} stems={stems} />
      ))}
      {!isCalm && Array.from({ length: mothCount }, (_, i) => <Flyer key={i} />)}
    </div>
  )
}
