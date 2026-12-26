import { useEffect } from 'react'
import { useAppUpdate } from '../../platform/native/app-update-store'
import { DreamButton } from '../../shared/ui/motion'
import { SettingsSection } from './SettingsSection'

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
    <SettingsSection title="版本更新">
      {currentVersion && <p className="text-sm text-fore-dim">目前版本 {currentVersion}</p>}
      <DreamButton
        type="button"
        variant="ghost"
        loading={phase === 'checking'}
        disabled={phase === 'downloading'}
        onClick={() => void check({ manual: true })}
        className="md:justify-self-start"
      >
        檢查更新
      </DreamButton>
      <p role="status" className={`text-label ${result === 'failed' ? 'text-warn' : 'text-fore-dim'}`}>
        {result === 'up-to-date' && '目前已經是最新版本'}
        {result === 'failed' && '無法檢查更新，請確認網路連線後再試一次。'}
      </p>
    </SettingsSection>
  )
}
