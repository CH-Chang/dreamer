import { reconnectDrive } from '../../app/drive-session'
import { signOut } from '../../app/sign-out'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { useConnection, type DriveProblem } from '../../stores/connection'
import { useSession } from '../../stores/session'

const remedies: Record<DriveProblem, { message: string; label: string; solve: () => Promise<void> }> = {
  access: { message: 'Google Drive 的授權已過期或被撤銷', label: '重新連接', solve: reconnectDrive },
  missing: {
    message: '找不到試算表「夢貘日記」，它可能已被刪除',
    label: '重新開啟日記',
    solve: () => signOut({ keepDrafts: true }),
  },
}

export default function DriveNotice() {
  const problem = useConnection((state) => state.driveProblem)
  const isSignedIn = useSession((state) => state.user !== null)
  const { run, busy, error } = useAction((solve: () => Promise<void>) => solve())
  if (!problem || !isSignedIn) return null
  const { message, label, solve } = remedies[problem]

  return (
    <div className="safe-x safe-b pointer-events-none fixed inset-x-0 bottom-(--dock) z-40 flex justify-center">
      <div role="alert" className="menu pointer-events-auto flex flex-wrap items-center gap-x-3 py-1 pr-2 pl-5">
        {message}
        <DreamButton type="button" variant="quiet" loading={busy} onClick={() => run(solve)}>
          {label}
        </DreamButton>
        <ErrorText>{error}</ErrorText>
      </div>
    </div>
  )
}
