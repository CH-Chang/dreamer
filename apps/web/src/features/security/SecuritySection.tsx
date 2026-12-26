import { lazy, Suspense } from 'react'
import { isAndroid } from '../../platform/native'
import { useConnection } from '../../stores/connection'
import { SignedInDevices, SignInMethods } from '../settings/AccountPanel'
import { SettingsSection } from '../settings/SettingsSection'
import { AccountSecurity } from './AccountSecurity'

const ScreenshotSetting = isAndroid ? lazy(() => import('./ScreenshotSetting')) : null

export function SecuritySection() {
  const mode = useConnection((state) => state.mode)

  return (
    <SettingsSection title="帳號安全">
      <div className="panel p-5 sm:p-6">
        {mode === 'server' && <AccountSecurity />}
        {mode === 'server' && <SignedInDevices />}
        <SignInMethods />
        {ScreenshotSetting && (
          <Suspense>
            <ScreenshotSetting />
          </Suspense>
        )}
      </div>
    </SettingsSection>
  )
}
