import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { motion as m, AnimatePresence } from 'framer-motion'
import type { CategoryView } from '@dreamer/core'
import { CategoryIcon } from './CategoryIcon'
import { isComposing } from '../../shared/ui/isComposing'
import { useOverlay } from '../../shared/ui/use-overlay'
import { useCategories } from './use-categories'

interface Props {
  selected: string[]
  onChange: (ids: string[]) => void
}

export function TagInput({ selected, onChange }: Props) {
  const listId = useId()
  const { data: categories = [], error } = useCategories()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const keyword = query.replace(/^[#＃]/, '').trim().toLowerCase()
  const matches = categories.filter(
    ({ id, name }) => !selected.includes(id) && name.toLowerCase().includes(keyword),
  )
  const selectedCategories = categories.filter(({ id }) => selected.includes(id))
  const expanded = open && matches.length > 0

  useOverlay(expanded, () => setOpen(false))

  const select = (category: CategoryView) => {
    onChange([...selected, category.id])
    setQuery('')
    setActive(0)
    inputRef.current?.focus()
  }

  const remove = (id: string) => {
    onChange(selected.filter((selectedId) => selectedId !== id))
    inputRef.current?.focus()
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (isComposing(event)) return
    if (event.key === 'Backspace' && !query && selectedCategories.length) {
      remove(selectedCategories.at(-1)!.id)
    } else if (event.key === 'Enter') {
      if (expanded) select(matches[active])
    } else if (event.key === 'ArrowDown') {
      setOpen(true)
      setActive(expanded ? Math.min(active + 1, matches.length - 1) : 0)
    } else if (event.key === 'ArrowUp') {
      setActive(Math.max(active - 1, 0))
    } else {
      return
    }
    event.preventDefault()
  }

  return (
    <div
      className="relative"
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}
    >
      {selectedCategories.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          <AnimatePresence initial={false}>
            {selectedCategories.map((category) => (
              <m.li
                key={category.id}
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="chip pr-0"
                style={{ '--chip': category.color } as CSSProperties}
              >
                <CategoryIcon icon={category.icon} name={category.name} />
                {category.name}
                <button
                  type="button"
                  aria-label={`移除標籤 ${category.name}`}
                  onClick={() => remove(category.id)}
                  className="-my-2 flex h-11 w-11 items-center justify-center rounded-control transition-colors hover:text-warn active:text-accent"
                >
                  <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                    <path d="m2.5 2.5 7 7m0-7-7 7" />
                  </svg>
                </button>
              </m.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      <input
        ref={inputRef}
        role="combobox"
        aria-label="標籤"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={expanded ? `${listId}-${active}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
          setOpen(event.target.value !== '')
        }}
        onClick={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        placeholder={selected.length === 0 ? '# 輸入標籤名稱' : ''}
        className="field"
      />
      {error != null && <p className="field-error">標籤載入失敗，請稍後再試</p>}
      <AnimatePresence>
        {expanded && (
          <m.ul
            id={listId}
            role="listbox"
            aria-label="標籤"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="menu absolute inset-x-0 top-full z-20 mt-1.5 max-h-60"
          >
            {matches.map((category, index) => (
              <li
                key={category.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                data-active={index === active || undefined}
                onMouseDown={(event) => event.preventDefault()}
                onPointerMove={() => index !== active && setActive(index)}
                onClick={() => select(category)}
                className="menu-item"
              >
                <span aria-hidden="true" style={{ color: category.color || undefined }}>
                  <CategoryIcon icon={category.icon} name={category.name} />
                </span>
                {category.name}
                <span className="ml-auto h-2 w-2 rounded-full" style={{ backgroundColor: category.color }} />
              </li>
            ))}
          </m.ul>
        )}
      </AnimatePresence>
    </div>
  )
}
