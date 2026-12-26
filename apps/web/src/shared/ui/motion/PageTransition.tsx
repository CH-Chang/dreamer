import type { ReactNode } from 'react'

export const PageTransition = ({ children }: { children: ReactNode }) => <div className="page-enter">{children}</div>
