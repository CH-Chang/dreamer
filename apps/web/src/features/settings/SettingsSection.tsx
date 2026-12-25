import { useId, type ReactNode } from 'react'

export function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()

  return (
    <section aria-labelledby={id} className="grid gap-4 border-b border-line pb-8 last:border-0">
      <h2 id={id} className="font-serif text-lg">
        {title}
      </h2>
      {children}
    </section>
  )
}
