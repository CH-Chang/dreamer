import { lazy, Suspense } from 'react'
import { isAndroid, isNative } from '../../platform/native'
import { isStandalone } from '../../platform/runtime'
import { androidAppUrl } from '../../shared/android-app'
import { Plate } from '../../shared/engraving'
import { PageHead } from '../../shared/ui/PageHead'
import { Row, Rows } from '../../shared/ui/Row'
import { useCapabilities, useConnection } from '../../stores/connection'
import { useSession } from '../../stores/session'
import { MatchSettings } from '../matching/MatchSettings'
import { BackToMe } from '../me/BackToMe'
import { MicrophoneSetting } from '../microphone/MicrophoneSetting'
import { SecuritySection } from '../security/SecuritySection'
import { useSecurity } from '../security/use-security'
import { StoragePlace } from '../storage-place/StoragePlace'
import { AccountDeletion, DataDownload, DriveDeletion } from './AccountPanel'
import { AiSettings } from './AiSettings'
import { BlockedPeople } from './BlockedPeople'
import { ConnectionTest } from './ConnectionTest'
import { Preferences } from './Preferences'
import { SettingsSection } from './SettingsSection'

const ConnectionPanel = lazy(() => import('../connection/ConnectionPanel'))
const AppUpdateSetting = isAndroid ? lazy(() => import('./AppUpdateSetting').then((page) => ({ default: page.AppUpdateSetting }))) : null

const InterfaceSetting = isAndroid ? lazy(() => import('./InterfaceSetting').then((page) => ({ default: page.InterfaceSetting }))) : null

const SafeKey = () => <Plate picture={{ kind: 'key', lit: useSecurity().data?.twoStep }} />

export default function SettingsPage() {
  const user = useSession((state) => state.user)
  const { handles, social } = useCapabilities()
  const isServer = useConnection((state) => state.mode === 'server')
  if (!user) return null

  return (
    <>
      {isServer ? <SafeKey /> : <Plate picture={{ kind: 'key' }} />}
      <div className="page-body">
        <PageHead title="設定" back={<BackToMe />} />
        <div className="page-columns">
          <SecuritySection />
          <div className="grid content-start gap-12">
            <Preferences user={user} />
            <SettingsSection title="AI 和語音">
              <Rows>
                <AiSettings user={user} />
                {isNative && <MicrophoneSetting />}
              </Rows>
            </SettingsSection>
            {social && (
              <SettingsSection title="往來">
                <Rows>
                  <MatchSettings />
                  <BlockedPeople />
                </Rows>
              </SettingsSection>
            )}
            <SettingsSection title="資料">
              <Rows>
                <StoragePlace />
                {isServer && <ConnectionTest />}
                {isStandalone && (
                  <Suspense>
                    <ConnectionPanel />
                  </Suspense>
                )}
                {InterfaceSetting && (
                  <Suspense>
                    <InterfaceSetting />
                  </Suspense>
                )}
                {AppUpdateSetting && (
                  <Suspense>
                    <AppUpdateSetting />
                  </Suspense>
                )}
                {!isNative && <Row icon="phone" label="下載 Android App" hint="從 GitHub 下載 APK" href={androidAppUrl} />}
                <DataDownload />
                {handles ? <AccountDeletion handle={user.handle} /> : <DriveDeletion />}
              </Rows>
            </SettingsSection>
          </div>
        </div>
      </div>
    </>
  )
}
