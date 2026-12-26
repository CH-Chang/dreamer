import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { shortTime } from './format'

interface Props {
  to: string
  isActive: boolean
  seal: ReactNode
  name: string
  line: ReactNode
  unread: number
  time: string
}

export const Unread = ({ count, unit }: { count: number; unit: string }) => (
  <span className="unread-mark">
    {count > 99 ? '99+' : count}
    <span className="sr-only"> {unit}</span>
  </span>
)

export const MailRow = ({ to, isActive, seal, name, line, unread, time }: Props) => (
  <Link to={to} aria-current={isActive ? 'page' : undefined} className="mail-row">
    {seal}
    <span className="mail-row-text">
      <strong>{name}</strong>
      <span data-unread={unread > 0 || undefined}>{line}</span>
    </span>
    <span className="mail-row-side">
      <time dateTime={time}>{shortTime(time)}</time>
      {unread > 0 && <Unread count={unread} unit="則未讀" />}
    </span>
  </Link>
)
