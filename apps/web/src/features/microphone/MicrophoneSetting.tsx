import { openMicrophoneSettings, requestMicrophone, useMicrophone } from '../../platform/native/microphone'
import { DreamButton } from '../../shared/ui/motion'
import { useAction } from '../../shared/use-action'
import { SettingsSection } from '../settings/SettingsSection'

function describeStatus(available: boolean | null, permission: string | null) {
  if (available === false) return '這台裝置沒有語音辨識服務，不能用語音輸入。'
  if (permission === 'granted') return '已允許，只在你按下麥克風時收音。'
  return permission === 'denied' ? '麥克風權限已關閉。' : '還沒允許使用麥克風。'
}

export function MicrophoneSetting() {
  const { available, permission } = useMicrophone()
  const { run, busy } = useAction(requestMicrophone)
  const canAsk = permission !== 'granted' && permission !== 'denied'

  return (
    <SettingsSection title="麥克風">
      <p className="text-sm text-fore-dim">{describeStatus(available, permission)}</p>
      {available && (
        <DreamButton
          type="button"
          variant="ghost"
          loading={busy}
          onClick={() => (canAsk ? run() : openMicrophoneSettings())}
          className="md:justify-self-start"
        >
          {canAsk ? '允許使用麥克風' : '開啟系統設定'}
        </DreamButton>
      )}
    </SettingsSection>
  )
}
