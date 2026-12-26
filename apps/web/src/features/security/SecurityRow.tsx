import { useId, type ReactNode } from 'react'
import { Icon, type IconName } from '../../shared/motifs'

interface Props {
  icon: IconName
  title: string
  state?: string
  active?: boolean
  children: ReactNode
}

export function SecurityRow({ icon, title, state, active = false, children }: Props) {
  const id = useId()

  return (
    <section
      aria-labelledby={id}
      className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3.5 border-t border-line py-5 first:border-0 first:pt-0 last:pb-0"
    >
      <span className={`mt-0.5 ${active ? 'text-accent' : 'text-fore-faint'}`}>
        <Icon name={icon} />
      </span>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 id={id}>{title}</h3>
          {state && (
            <span aria-live="polite" className={`text-label ${active ? 'text-accent' : 'text-fore-dim'}`}>
              {state}
            </span>
          )}
        </div>
        {children}
      </div>
    </section>
  )
}
