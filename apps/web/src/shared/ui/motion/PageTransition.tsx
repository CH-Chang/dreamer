import type { CSSProperties, ReactNode } from 'react'

export const PageTransition = ({ travel = false, children }: { travel?: boolean; children: ReactNode }) => (
  <>
    <div className="page-enter" style={travel ? ({ '--page-y': '14px' } as CSSProperties) : undefined}>
      {children}
    </div>
    <div className="page-ink" aria-hidden="true" />
  </>
)
