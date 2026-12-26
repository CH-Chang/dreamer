import { openMicrophoneSettings, requestMicrophone, useMicrophone } from '../../platform/native/microphone'
import { Row } from '../../shared/ui/Row'
import { useAction } from '../../shared/use-action'

function describeStatus(available: boolean | null, permission: string | null) {
  if (available === false) return '這台裝置沒有語音辨識服務，不能用語音輸入'
  if (permission === 'granted') return '已允許，只在你按下麥克風時收音'
  return permission === 'denied' ? '麥克風權限已關閉' : '還沒允許使用麥克風'
}

export function MicrophoneSetting() {
  const { available, permission } = useMicrophone()
  const { run, busy } = useAction(requestMicrophone)
  const canAsk = permission !== 'granted' && permission !== 'denied'

  return (
    <Row
      icon="mic"
      label="麥克風"
      hint={describeStatus(available, permission)}
      value={available ? (canAsk ? '允許' : '系統設定') : undefined}
      busy={busy}
      onClick={available ? () => (canAsk ? run() : openMicrophoneSettings()) : undefined}
    />
  )
}
