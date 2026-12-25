import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion as m } from 'framer-motion'
import { Icon } from '../motifs'
import { useOverlay } from './use-overlay'

export interface SelectOption<T extends string = string> {
  value: T
  label: string
  description?: string
}

export interface CustomSelectProps<T extends string = string> {
  id?: string
  value: T
  onChange: (value: T) => void
  options: SelectOption<T>[]
  className?: string
  buttonClassName?: string
  dropdownClassName?: string
  'aria-label'?: string
  disabled?: boolean
}

const TYPEAHEAD_MS = 600
const MARGIN = 8
const MIN_WIDTH = 160
const MAX_HEIGHT = 320
const OPTION_HEIGHT = 56

function placeBeside(button: HTMLElement, optionCount: number): CSSProperties {
  const rect = button.getBoundingClientRect()
  const width = Math.min(Math.max(rect.width, MIN_WIDTH), window.innerWidth - MARGIN * 2)
  const left = Math.max(MARGIN, Math.min(rect.left, window.innerWidth - width - MARGIN))
  const below = window.innerHeight - rect.bottom - MARGIN * 2
  const above = rect.top - MARGIN * 2
  const needed = Math.min(MAX_HEIGHT, optionCount * OPTION_HEIGHT)
  return below < needed && above > below
    ? { left, width, bottom: window.innerHeight - rect.top + 6, maxHeight: Math.min(MAX_HEIGHT, above) }
    : { left, width, top: rect.bottom + 6, maxHeight: Math.min(MAX_HEIGHT, below) }
}

export function CustomSelect<T extends string = string>({
  id,
  value,
  onChange,
  options,
  className = '',
  buttonClassName = '',
  dropdownClassName = '',
  'aria-label': ariaLabel,
  disabled = false,
}: CustomSelectProps<T>) {
  const listId = useId()
  const [isOpen, setIsOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [placement, setPlacement] = useState<CSSProperties>({})
  const [portalHost, setPortalHost] = useState<Element>(document.body)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const typed = useRef({ text: '', at: 0 })

  const selectedIndex = options.findIndex((option) => option.value === value)
  const selected = options[selectedIndex] ?? options[0]

  const open = (index = Math.max(selectedIndex, 0)) => {
    setPortalHost(buttonRef.current!.closest('[data-dialog-root]') ?? document.body)
    setActive(index)
    setIsOpen(true)
  }

  const choose = (index: number) => {
    setIsOpen(false)
    if (options[index]) onChange(options[index].value)
  }

  useOverlay(isOpen, () => setIsOpen(false))

  useLayoutEffect(() => {
    if (!isOpen) return
    const place = () => setPlacement(placeBeside(buttonRef.current!, options.length))
    const onScroll = (event: Event) => {
      if (event.target !== listRef.current) place()
    }
    const onMouseDown = ({ target }: MouseEvent) => {
      if (!buttonRef.current?.contains(target as Node) && !listRef.current?.contains(target as Node)) {
        setIsOpen(false)
      }
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', onScroll, true)
    document.addEventListener('mousedown', onMouseDown)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', onScroll, true)
      document.removeEventListener('mousedown', onMouseDown)
    }
  }, [isOpen, options.length])

  useEffect(() => {
    if (isOpen) listRef.current?.children[active]?.scrollIntoView?.({ block: 'nearest' })
  }, [isOpen, active])

  const typeahead = (key: string) => {
    const now = performance.now()
    const text = (now - typed.current.at < TYPEAHEAD_MS ? typed.current.text + key : key).toLowerCase()
    typed.current = { text, at: now }
    const current = Math.max(isOpen ? active : selectedIndex, 0)
    const start = text.length === 1 ? current + 1 : current
    for (let offset = 0; offset < options.length; offset++) {
      const index = (start + offset) % options.length
      if (options[index].label.toLowerCase().startsWith(text)) {
        open(index)
        return
      }
    }
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    const last = options.length - 1
    const { key } = event
    if (key === 'Tab') {
      setIsOpen(false)
      return
    }
    if (key === 'Home') open(0)
    else if (key === 'End') open(last)
    else if (key === 'ArrowDown') open(isOpen ? Math.min(active + 1, last) : undefined)
    else if (key === 'ArrowUp') open(isOpen ? Math.max(active - 1, 0) : undefined)
    else if (key === 'Enter' || key === ' ') {
      if (isOpen) choose(active)
      else open()
    } else {
      if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) typeahead(key)
      return
    }
    event.preventDefault()
  }

  return (
    <div className={`relative inline-block text-left ${className}`}>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listId : undefined}
        aria-activedescendant={isOpen ? `${listId}-${active}` : undefined}
        aria-label={ariaLabel ?? (id ? undefined : selected?.label)}
        onClick={() => (isOpen ? setIsOpen(false) : open())}
        onKeyDown={handleKeyDown}
        className={`field inline-flex select-none items-center justify-between gap-3 text-left ${buttonClassName}`}
      >
        <span className="truncate">{selected?.label ?? value}</span>
        <span className={`text-accent transition-transform duration-300 ease-tide ${isOpen ? '-scale-y-100' : ''}`}>
          <Icon name="down" />
        </span>
      </button>

      {createPortal(
        <AnimatePresence>
          {isOpen && (
            <m.div
              ref={listRef}
              id={listId}
              role="listbox"
              tabIndex={-1}
              aria-label={ariaLabel}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              style={placement}
              className={`menu fixed z-60 ${dropdownClassName}`}
            >
              {options.map((option, index) => (
                <div
                  key={option.value}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={option.value === value}
                  data-active={index === active || undefined}
                  onPointerMove={() => index !== active && setActive(index)}
                  onClick={() => choose(index)}
                  className="menu-item justify-between"
                >
                  <span className="flex flex-col">
                    {option.label}
                    {option.description && (
                      <span className="text-label text-fore-faint">{option.description}</span>
                    )}
                  </span>
                  {option.value === value && <Icon name="check" />}
                </div>
              ))}
            </m.div>
          )}
        </AnimatePresence>,
        portalHost,
      )}
    </div>
  )
}
