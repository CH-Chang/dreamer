import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion as m, useIsPresent } from 'framer-motion'
import { Icon } from '../../motifs'
import { useOverlay } from '../use-overlay'
import { IconButton } from './DreamButton'

interface DialogProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  labelledBy?: string
  describedBy?: string
  role?: 'dialog' | 'alertdialog'
  className?: string
  children: ReactNode
}

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

const openDialogs: HTMLElement[] = []

function lockScroll(root: HTMLElement) {
  if (openDialogs.push(root) > 1) return
  const { style, clientWidth } = document.documentElement
  document.body.style.paddingRight = `${window.innerWidth - clientWidth}px`
  style.overflow = 'hidden'
}

function unlockScroll(root: HTMLElement) {
  openDialogs.splice(openDialogs.indexOf(root), 1)
  if (openDialogs.length) return
  document.body.style.paddingRight = ''
  document.documentElement.style.overflow = ''
}

export function Dialog({ open, ...props }: DialogProps) {
  return createPortal(
    <AnimatePresence>{open && <DialogSurface key="dialog" {...props} />}</AnimatePresence>,
    document.body,
  )
}

function DialogSurface({
  onClose,
  title,
  labelledBy,
  describedBy,
  role = 'dialog',
  className = '',
  children,
}: Omit<DialogProps, 'open'>) {
  const titleId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const surfaceRef = useRef<HTMLDivElement>(null)
  const isPresent = useIsPresent()
  const [opener] = useState(() => document.activeElement as HTMLElement | null)

  useOverlay(isPresent, onClose, surfaceRef)

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const root = rootRef.current!
    if (openDialogs.at(-1) !== root) return
    if (event.key !== 'Tab') return
    const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (item) => item.checkVisibility?.() ?? true,
    )
    const active = document.activeElement
    const edge = event.shiftKey ? items[0] : items.at(-1)
    if (!items.length || active === edge || active === root || !root.contains(active)) {
      event.preventDefault()
      const target = event.shiftKey ? items.at(-1) : items[0]
      ;(target ?? root).focus()
    }
  })

  useEffect(() => {
    if (!isPresent) return
    const root = rootRef.current!
    const listener = (event: KeyboardEvent) => handleKeyDown(event)
    lockScroll(root)
    if (!root.contains(document.activeElement)) {
      const target = root.querySelector<HTMLElement>('[data-autofocus]') ?? root
      target.focus({ preventScroll: true })
    }
    document.addEventListener('keydown', listener)
    return () => {
      document.removeEventListener('keydown', listener)
      unlockScroll(root)
      const above = openDialogs.at(-1)
      if (!above || above.contains(opener)) opener?.focus({ preventScroll: true })
    }
  }, [isPresent, opener])

  return (
    <div
      ref={rootRef}
      role={role}
      aria-modal="true"
      aria-labelledby={labelledBy ?? titleId}
      aria-describedby={describedBy}
      tabIndex={-1}
      data-dialog-root
      onClick={(event) => event.stopPropagation()}
      className={`fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6 ${isPresent ? '' : 'pointer-events-none'}`}
    >
      <m.div
        aria-hidden="true"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="absolute inset-0 bg-scrim"
      />
      <m.div
        ref={surfaceRef}
        initial={{ opacity: 0, y: 48 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 28, transition: { duration: 0.16 } }}
        transition={{ duration: 0.4, ease: [0.22, 0.8, 0.2, 1] }}
        className={`sheet ${className}`}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 px-6 pt-5 pb-3">
          <h2 id={titleId} className="py-2 text-head">
            {title}
          </h2>
          {role === 'dialog' && (
            <IconButton label="關閉" onClick={onClose} className="-mr-2">
              <Icon name="close" />
            </IconButton>
          )}
        </div>
        <div className="safe-b min-h-0 overflow-y-auto overscroll-contain px-6">{children}</div>
      </m.div>
    </div>
  )
}
