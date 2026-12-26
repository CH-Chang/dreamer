import { useState } from 'react'
import { checkServer } from '../../app/server-gateway'
import { useAction } from '../../shared/use-action'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { SettingsSection } from './SettingsSection'

export function ConnectionTest() {
  const [connected, setConnected] = useState(false)
  const { run, busy, error } = useAction(async () => {
    setConnected(false)
    await checkServer()
    setConnected(true)
  })

  return (
    <SettingsSection title="連線狀態">
      <DreamButton type="button" variant="ghost" loading={busy} onClick={run} className="md:justify-self-start">
        檢查連線
      </DreamButton>
      <p role="status" className="text-label text-fore-dim">
        {connected && '伺服器連線正常'}
      </p>
      <ErrorText>{error}</ErrorText>
    </SettingsSection>
  )
}
