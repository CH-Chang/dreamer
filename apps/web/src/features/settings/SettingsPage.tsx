import { lazy, Suspense } from 'react'
import { isAndroid, isNative } from '../../platform/native'
import { isStandalone } from '../../platform/runtime'
import { useAiKey } from '../../stores/ai-key'
import { useCapabilities, useConnection } from '../../stores/connection'
import { useSession } from '../../stores/session'
import { MatchSettings } from '../matching/MatchSettings'
import { BackToMe } from '../me/BackToMe'
import { MicrophoneSetting } from '../microphone/MicrophoneSetting'
import { StoragePlace } from '../storage-place/StoragePlace'
import { AccountDeletion, DataDownload, DriveDeletion, SignedInDevices, SignInMethods } from './AccountPanel'
import { AiSettings } from './AiSettings'
import { BlockedPeople } from './BlockedPeople'
import { ConnectionTest } from './ConnectionTest'
import { Preferences } from './Preferences'

const ModelSettings = lazy(() => import('../admin/ModelSettings').then((page) => ({ default: page.ModelSettings })))
const ConnectionPanel = lazy(() => import('../connection/ConnectionPanel'))
const AppUpdateSetting = isAndroid ? lazy(() => import('./AppUpdateSetting').then((page) => ({ default: page.AppUpdateSetting }))) : null

export default function SettingsPage() {
  const user = useSession((state) => state.user)
  const { handles, social, systemAi } = useCapabilities()
  const mode = useConnection((state) => state.mode)
  const withKey = useAiKey((state) => state.key !== null)
  if (!user) return null

  return (
    <div className="mx-auto grid max-w-md gap-8">
      <header className="grid gap-1">
        <BackToMe />
        <h1 className="font-serif text-title">設定</h1>
      </header>
      <Preferences user={user} />
      <AiSettings user={user} />
      {!systemAi && (withKey || user.custom_gcp_project_id) && (
        <Suspense>
          <ModelSettings withKey={withKey} />
        </Suspense>
      )}
      <StoragePlace />
      {social && <MatchSettings />}
      {social && <BlockedPeople />}
      <SignInMethods />
      {mode === 'server' && <SignedInDevices />}
      {mode === 'server' && <ConnectionTest />}
      {isStandalone && (
        <Suspense>
          <ConnectionPanel />
        </Suspense>
      )}
      {isNative && <MicrophoneSetting />}
      {AppUpdateSetting && (
        <Suspense>
          <AppUpdateSetting />
        </Suspense>
      )}
      <DataDownload />
      {handles ? <AccountDeletion handle={user.handle} /> : <DriveDeletion />}
    </div>
  )
}
