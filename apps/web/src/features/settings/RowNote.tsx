import type { ReactNode } from 'react'

export const RowNote = ({ warn = false, children }: { warn?: boolean; children: ReactNode }) => (
  <li className="has-[:empty]:border-0">
    <p role="status" className={`text-small not-empty:py-2 ${warn ? 'text-warn' : 'text-fore-dim'}`}>
      {children}
    </p>
  </li>
)
