import { TAPIR, TAPIR_LINES } from './tapir'

export const BakuMark = ({ className = '' }: { className?: string }) => (
  <svg viewBox="28 14 288 216" className={className} fill="currentColor" aria-hidden="true">
    <path d={TAPIR.far} opacity="0.5" />
    <path d={TAPIR.tail + TAPIR.body + TAPIR.ear} />
    <path
      d={TAPIR_LINES[0] + TAPIR_LINES[4] + TAPIR.eye}
      fill="none"
      className="stroke-ground-950"
      strokeWidth="6"
      strokeLinecap="round"
    />
  </svg>
)
