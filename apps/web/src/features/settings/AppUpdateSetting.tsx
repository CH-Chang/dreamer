import { useEffect } from 'react'
import { useAppUpdate } from '../../platform/native/app-update-store'
import { Row } from '../../shared/ui/Row'
import { RowNote } from './RowNote'

const notes: Record<string, string> = {
  'up-to-date': '目前已經是最新版本',
  failed: '無法檢查更新，請確認網路連線後再試一次。',
}

export function AppUpdateSetting() {
  const currentVersion = useAppUpdate((state) => state.currentVersion)
  const phase = useAppUpdate((state) => state.phase)
  const result = useAppUpdate((state) => state.result)
  const loadVersion = useAppUpdate((state) => state.loadVersion)
  const check = useAppUpdate((state) => state.check)

  useEffect(() => {
    void loadVersion()
  }, [loadVersion])

  return (
    <>
      <Row
        icon="refresh"
        label="檢查更新"
        hint={currentVersion ? `目前版本 ${currentVersion}` : undefined}
        busy={phase === 'checking'}
        disabled={phase === 'downloading'}
        onClick={() => void check({ manual: true })}
      />
      <RowNote warn={result === 'failed'}>{result && notes[result]}</RowNote>
    </>
  )
}
