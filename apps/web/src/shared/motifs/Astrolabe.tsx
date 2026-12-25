import type { ReactNode } from 'react'
import { ruler } from './seed'
import { sigils } from './sigils'

const outerTicks = ruler(120, 86, 7)
const innerTicks = `${ruler(60, 66, 4)}M-70 0H-59M70 0H69M0 -70V-57M0 70V57`

export const Astrolabe = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`astrolabe ${className}`}>
    <svg viewBox="-100 -100 200 200" aria-hidden="true">
      <g className="astrolabe-outer">
        <circle r="97" />
        <circle r="94" />
        <path d={outerTicks} />
        {Object.values(sigils).map((path, i) => (
          <path key={path} transform={`rotate(${i * 60}) translate(-5 -83) scale(0.42)`} d={path} />
        ))}
      </g>
      <g className="astrolabe-inner">
        <circle r="70" />
        <circle cx="11" r="58" />
        <path d={innerTicks} />
        {[20, 92, 164, 236, 308].map((angle) => (
          <circle key={angle} className="astrolabe-star" r="1.6" transform={`rotate(${angle}) translate(63)`} />
        ))}
      </g>
    </svg>
    {children}
  </div>
)
