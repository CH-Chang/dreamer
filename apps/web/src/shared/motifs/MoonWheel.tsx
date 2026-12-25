import { ruler } from './seed'

const ticks = ruler(180, 91, 5)

export const MoonWheel = ({ className = '' }: { className?: string }) => (
  <svg className={`moon-wheel ${className}`} viewBox="-100 -100 200 200" aria-hidden="true">
    <circle r="99" />
    <circle r="97.5" />
    <circle r="90" />
    <path d={ticks} />
  </svg>
)
