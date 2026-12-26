import { useId, type ReactNode } from 'react'

export function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()

  return (
    <section aria-labelledby={id} className="grid content-start gap-2">
      <h2 id={id} className="text-head">
        {title}
      </h2>
      {children}
    </section>
  )
}
