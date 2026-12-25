import { Link } from 'react-router-dom'
import { messageOf } from '../errors'
import { Icon } from '../motifs'
import { DreamButton } from './motion'

export const ErrorText = ({ children }: { children: string | null }) =>
  children && (
    <p role="alert" className="field-error">
      {children}
    </p>
  )

export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-4 py-10 text-center">
      <p>{messageOf(error)}</p>
      <DreamButton type="button" variant="ghost" onClick={onRetry}>
        重試
      </DreamButton>
    </div>
  )
}

export const BackToCalendar = () => (
  <Link to="/calendar" className="btn btn-quiet -ml-2.5">
    <Icon name="back" />
    返回日曆
  </Link>
)
