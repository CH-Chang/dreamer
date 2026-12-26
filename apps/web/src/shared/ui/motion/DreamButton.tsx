import type { ComponentPropsWithRef, ElementType, MouseEvent, ReactNode, Ref } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { sceneBus } from '../../engraving/sceneBus'
import { Spinner } from '../Spinner'

interface ButtonLook {
  variant?: 'primary' | 'ghost' | 'quiet' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  icon?: ReactNode
}

type DreamButtonProps<E extends ElementType> = ButtonLook & {
  as?: E
  loading?: boolean
} & Omit<ComponentPropsWithRef<E>, keyof ButtonLook | 'as' | 'loading'>

type DreamLinkProps = ButtonLook & LinkProps & { ref?: Ref<HTMLAnchorElement> }

type IconButtonProps = Omit<ComponentPropsWithRef<'button'>, 'aria-label'> & { label: string }

const look = (variant: string, size: string, className = '') =>
  `btn btn-${variant} btn-${size} ${className}`

function ignoreClick(event: MouseEvent) {
  event.preventDefault()
  event.stopPropagation()
}

const DONE_MS = 900

function shine(button: Element) {
  button.setAttribute('data-done', '')
  setTimeout(() => button.removeAttribute('data-done'), DONE_MS)
  const { left, top, width, height } = button.getBoundingClientRect()
  sceneBus.pulse(left + width / 2, top + height / 2, 0.8)
}

// A form that shows no error after the wait has succeeded.
function watchWait(wait: HTMLElement) {
  const button = wait.parentElement!
  return () =>
    queueMicrotask(() => {
      const form = button.closest('form')
      if (!wait.isConnected && form?.isConnected && !form.querySelector('[role="alert"]')) shine(button)
    })
}

export function DreamButton<E extends ElementType = 'button'>({
  as,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  className,
  children,
  ...props
}: DreamButtonProps<E>) {
  const Tag: ElementType = as ?? 'button'
  const rest = props as ComponentPropsWithRef<'button'>
  return (
    <Tag
      {...rest}
      onClick={loading ? ignoreClick : rest.onClick}
      aria-busy={loading || undefined}
      aria-disabled={loading || rest['aria-disabled']}
      className={look(variant, size, className)}
    >
      {icon}
      {children}
      {loading && (
        <span ref={watchWait} className="btn-wait">
          <Spinner size="sm" variant="current" />
        </span>
      )}
    </Tag>
  )
}

export const DreamLink = ({
  variant = 'primary',
  size = 'md',
  icon,
  className,
  children,
  ...rest
}: DreamLinkProps) => (
  <Link {...rest} className={look(variant, size, className)}>
    {icon}
    {children}
  </Link>
)

export const IconButton = ({ label, className = '', children, ...rest }: IconButtonProps) => (
  <button type="button" title={label} {...rest} aria-label={label} className={`btn btn-icon ${className}`}>
    {children}
  </button>
)
