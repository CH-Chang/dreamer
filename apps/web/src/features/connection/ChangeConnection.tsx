import { changeConnection } from '../../app/sign-out'
import { DreamButton } from '../../shared/ui/motion'
import { useAction } from '../../shared/use-action'
import { useConnection } from '../../stores/connection'

export default function ChangeConnection() {
  const { mode, serverUrl } = useConnection()
  const { run, busy } = useAction(changeConnection)

  return (
    <div className="text-small text-fore-dim">
      {mode === 'server' && <p className="wrap-anywhere">{serverUrl}</p>}
      <DreamButton type="button" variant="quiet" loading={busy} onClick={run} className="-ml-2.5">
        更換連線方式
      </DreamButton>
    </div>
  )
}
