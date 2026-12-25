import { useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../../shared/motifs'
import { isComposing } from '../../shared/ui/isComposing'

interface Props {
  className?: string
  initialQuery?: string
}

export function SearchBox({ className = '', initialQuery = '' }: Props) {
  const navigate = useNavigate()
  const [value, setValue] = useState(initialQuery)

  const handleKeyDown = (event: KeyboardEvent) => {
    const query = value.trim()
    if (event.key !== 'Enter' || isComposing(event) || !query) return
    navigate(`/search?q=${encodeURIComponent(query)}`)
  }

  return (
    <div className={`group relative ${className}`}>
      <span className="pointer-events-none absolute top-1/2 left-0 -translate-y-1/2 text-fore-dim transition-colors group-focus-within:text-accent">
        <Icon name="search" />
      </span>
      <input
        type="search"
        enterKeyHint="search"
        aria-label="搜尋"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="搜尋夢境"
        className="field pl-8"
      />
    </div>
  )
}
