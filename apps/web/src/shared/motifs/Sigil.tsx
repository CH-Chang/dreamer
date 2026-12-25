import { hashOf } from './seed'
import { sigils } from './sigils'

const crowns = ['M12 3a2.5 2.5 0 1 0 .1 0', 'M5 4q7 9 14 0', 'M12 3l4 5h-8Z', 'M7 8a5 5 0 0 1 10 0', 'M6 8l6 -5l6 5']
const stems = ['M12 8v9', 'M12 8q-4 4 0 9', 'M12 8v9M7 12h10', 'M12 8v9M7 15l5 -4l5 4', 'M12 8v9M8 10v4M16 10v4']
const bases = ['M7 20h10', 'M5 18q7 5 14 0', 'M8 21l4 -4l4 4', 'M12 17a2 2 0 1 0 .1 0']

function pathFor(seed: string) {
  const hash = hashOf(seed) >>> 0
  const pick = (parts: string[], step: number) => parts[Math.floor(hash / step) % parts.length]
  return sigils[seed] ?? pick(crowns, 1) + pick(stems, 5) + pick(bases, 25)
}

export const Sigil = ({ seed, className = '' }: { seed: string; className?: string }) => (
  <svg className={`sigil ${className}`} viewBox="0 0 24 24" aria-hidden="true">
    <path d={pathFor(seed)} />
  </svg>
)
