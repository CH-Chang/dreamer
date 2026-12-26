import { useState } from 'react'
import { checkServer } from '../../app/server-gateway'
import { useAction } from '../../shared/use-action'
import { Row } from '../../shared/ui/Row'
import { RowNote } from './RowNote'

export function ConnectionTest() {
  const [connected, setConnected] = useState(false)
  const { run, busy, error } = useAction(async () => {
    setConnected(false)
    await checkServer()
    setConnected(true)
  })

  return (
    <>
      <Row icon="globe" label="檢查連線" busy={busy} onClick={run} />
      <RowNote warn={error !== null}>{connected ? '伺服器連線正常' : error}</RowNote>
    </>
  )
}
