import type { ReactNode } from 'react'
import { Omen } from './Omen'

export const Letter = ({ children, sealed }: { children: ReactNode; sealed: boolean }) => (
  <div className="letter" data-sealed={sealed || undefined}>
    <div className="letter-text">{children}</div>
    <span className="letter-seal" aria-hidden="true">
      <i />
      <i />
      <Omen seed={typeof children === 'string' ? children : '夢貘'} />
    </span>
  </div>
)
