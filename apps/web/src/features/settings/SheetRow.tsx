import { useState, type ReactNode } from 'react'
import type { IconName } from '../../shared/motifs'
import { Dialog } from '../../shared/ui/motion'
import { Row } from '../../shared/ui/Row'

interface Props {
  icon: IconName
  label: string
  value?: string
  hint?: string
  children: ReactNode
}

export function SheetRow({ label, children, ...row }: Props) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Row label={label} onClick={() => setOpen(true)} {...row} />
      <Dialog open={open} onClose={() => setOpen(false)} title={label}>
        <div className="grid gap-6 pb-6">{children}</div>
      </Dialog>
    </>
  )
}
