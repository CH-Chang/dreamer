import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../shared/motifs'
import { useDream } from '../dreams/use-dream'
import { splitLinks } from './links'

export function MessageText({ text, withLinks }: { text: string; withLinks: boolean }) {
  const parts = useMemo(() => (withLinks ? splitLinks(text) : [{ text }]), [text, withLinks])

  return (
    <div className="message-text">
      {parts.map(({ text, href, dreamId }, index) => {
        if (dreamId) return <DreamCard key={index} id={dreamId} address={text} />
        if (!href) return text
        return (
          <a key={index} href={href} target="_blank" rel="noopener noreferrer" className="message-link">
            {text}
          </a>
        )
      })}
    </div>
  )
}

function DreamCard({ id, address }: { id: string; address: string }) {
  const { dream } = useDream(id)
  const to = `/dream/${id}`

  if (dream?.visibility !== 'public') {
    return (
      <Link to={to} className="message-link">
        {address}
      </Link>
    )
  }
  return (
    <Link to={to} className="message-dream">
      <Icon name="night" />
      <span>
        <strong>{dream.title || '沒有標題的夢'}</strong>
        <span>{dream.description}</span>
        {dream.author && <small>{dream.author.name}</small>}
      </span>
    </Link>
  )
}
