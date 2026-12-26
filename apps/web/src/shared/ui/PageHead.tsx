import type { ReactNode } from 'react'

export const PageHead = ({ title, back, note }: { title: string; back?: ReactNode; note?: ReactNode }) => (
  <header className="page-head">
    {back}
    <h1>{title}</h1>
    {note && <p>{note}</p>}
  </header>
)
