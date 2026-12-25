import { lazy, Suspense } from 'react'
import { isStandalone } from '../../platform/runtime'
import { useCapabilities, useConnection } from '../../stores/connection'
import { useSession } from '../../stores/session'
import { BackToMe } from '../me/BackToMe'
import { AccountDeletion, DataDownload, DriveDeletion, SignInMethods } from './AccountPanel'
import { AiSettingsForm } from './AiSettingsForm'
import { ConnectionTest } from './ConnectionTest'
import { Preferences } from './Preferences'

const ModelSettings = lazy(() => import('../admin/ModelSettings').then((page) => ({ default: page.ModelSettings })))
const ConnectionPanel = lazy(() => import('../connection/ConnectionPanel'))

export default function SettingsPage() {
  const user = useSession((state) => state.user)
  const { handles, systemAi } = useCapabilities()
  const mode = useConnection((state) => state.mode)
  if (!user) return null

  return (
    <div className="mx-auto grid max-w-md gap-8">
      <header className="grid gap-1">
        <BackToMe />
        <h1 className="font-serif text-title">設定</h1>
      </header>
      <Preferences user={user} />
      <AiSettingsForm key={user.id} user={user} />
      {!systemAi && (
        <Suspense>
          <ModelSettings />
        </Suspense>
      )}
      <SignInMethods />
      {mode === 'server' && <ConnectionTest />}
      {isStandalone && (
        <Suspense>
          <ConnectionPanel />
        </Suspense>
      )}
      <DataDownload />
      {handles ? <AccountDeletion handle={user.handle} /> : <DriveDeletion />}
    </div>
  )
}
