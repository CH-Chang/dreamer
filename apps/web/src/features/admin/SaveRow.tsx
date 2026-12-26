import { DreamButton } from '../../shared/ui/motion'

interface Props {
  busy: boolean
  saved: boolean
  disabled: boolean
  children: string
}

export const SaveRow = ({ busy, saved, disabled, children }: Props) => (
  <div className="grid items-center gap-x-4 gap-y-1 md:grid-cols-[auto_1fr]">
    <DreamButton variant="ghost" loading={busy} disabled={disabled}>
      {children}
    </DreamButton>
    <span role="status" className="min-h-6 text-small text-fore-dim max-md:text-center">
      {saved && '已儲存'}
    </span>
  </div>
)
