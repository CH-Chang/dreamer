import { Interface } from '../../platform/native/interface-plugin'
import { Row } from '../../shared/ui/Row'
import { useConnection } from '../../stores/connection'

export function InterfaceSetting() {
  const isServer = useConnection((state) => state.mode === 'server')
  const hint = isServer ? '目前使用網頁版。原生版更快，登入狀態會保留。' : '目前使用網頁版，原生版需要另外登入 Google。'
  return <Row icon="phone" label="切換到原生版" hint={hint} onClick={() => void Interface.openNative()} />
}
