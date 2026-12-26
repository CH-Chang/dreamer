import { useState } from 'react'
import { changeConnection } from '../../app/sign-out'
import { MessageBox } from '../../shared/ui/MessageBox'
import { DreamButton } from '../../shared/ui/motion'
import { useAction } from '../../shared/use-action'
import { useConnection } from '../../stores/connection'
import { hasWorkAtRisk } from '../../stores/generations'
import { SettingsSection } from '../settings/SettingsSection'

export default function ConnectionPanel() {
  const { mode, serverUrl } = useConnection()
  const [confirming, setConfirming] = useState(false)
  const { run, busy } = useAction(changeConnection)

  return (
    <SettingsSection title="連線方式">
      <p className="text-[0.9375rem] wrap-anywhere">{mode === 'drive' ? 'Google Drive' : serverUrl}</p>
      <p className="text-sm text-fore-dim">更換時會先登出。原本的夢和草稿會留在原處，不會搬到新的地方。</p>
      <DreamButton
        type="button"
        variant="ghost"
        loading={busy}
        onClick={() => (hasWorkAtRisk() ? setConfirming(true) : run())}
        className="md:justify-self-start"
      >
        登出並更換連線方式
      </DreamButton>
      <MessageBox
        open={confirming}
        title="作品還沒完成"
        message="現在更換會失去正在製作的作品。"
        confirmText="仍要更換"
        onConfirm={run}
        onCancel={() => setConfirming(false)}
      />
    </SettingsSection>
  )
}
