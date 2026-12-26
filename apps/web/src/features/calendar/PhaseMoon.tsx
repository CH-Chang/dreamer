import type { ReactNode } from 'react'
import { litPath } from '../../shared/engraving'
import './phase-moon.css'

export const PhaseMoon = ({ phase, children }: { phase: number; children?: ReactNode }) => (
  <svg viewBox="-12 -12 24 24" aria-hidden="true" className="phase-moon">
    {phase > 0 && <path className="phase-lit" d={litPath(phase, 9)} transform="rotate(-14)" />}
    <circle className="phase-rim" r="9" />
    {children}
  </svg>
)
