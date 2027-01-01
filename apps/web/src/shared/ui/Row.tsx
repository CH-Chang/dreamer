import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon, type IconName } from '../motifs/Icon'

interface RowProps {
  icon?: IconName
  label: ReactNode
  hint?: ReactNode
  value?: ReactNode
  to?: string
  href?: string
  onClick?: () => void
  tone?: 'warn'
  end?: ReactNode
  busy?: boolean
  disabled?: boolean
  'aria-expanded'?: boolean
  'aria-controls'?: string
}

export const Rows = ({ label, children }: { label?: string; children: ReactNode }) => (
  <ul aria-label={label} className="rows">
    {children}
  </ul>
)

export function Row({ icon, label, hint, value, to, href, onClick, tone, end, busy, disabled, ...aria }: RowProps) {
  const content = (
    <>
      {icon && <Icon name={icon} />}
      <span className="row-text">
        {label}
        {hint && (
          <>
            {' '}
            <small>{hint}</small>
          </>
        )}
      </span>
      {value !== undefined && (
        <>
          {' '}
          <span className="row-value">{value}</span>
        </>
      )}
      {end}
      {(to || href || onClick) && !end && <Icon name={aria['aria-expanded'] ? 'down' : 'next'} />}
    </>
  )

  return (
    <li>
      {to ? (
        <Link to={to} className="row" data-tone={tone}>
          {content}
        </Link>
      ) : href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="row" data-tone={tone}>
          {content}
        </a>
      ) : onClick ? (
        <button
          {...aria}
          type="button"
          aria-busy={busy}
          disabled={disabled}
          onClick={busy ? undefined : onClick}
          className="row"
          data-tone={tone}
        >
          {content}
        </button>
      ) : (
        <div className="row" data-tone={tone}>
          {content}
        </div>
      )}
    </li>
  )
}
