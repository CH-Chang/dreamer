import { lazy, Suspense } from 'react'
import { isAndroid } from '../../platform/native'
import { Rows } from '../../shared/ui/Row'
import { useConnection } from '../../stores/connection'
import { SignedInDevices, SignInMethods } from '../settings/AccountPanel'
import { SettingsSection } from '../settings/SettingsSection'
import { AccountSecurity } from './AccountSecurity'

const ScreenshotSetting = isAndroid ? lazy(() => import('./ScreenshotSetting')) : null

export function SecuritySection() {
  const isServer = useConnection((state) => state.mode === 'server')

  return (
    <SettingsSection title="帳號安全">
      {isServer && <AccountSecurity />}
      <div className={isServer ? '-mt-2 [&>ul]:border-t-0' : ''}>
        <Rows>
          {isServer && <SignedInDevices />}
          <SignInMethods />
          {ScreenshotSetting && (
            <Suspense>
              <ScreenshotSetting />
            </Suspense>
          )}
        </Rows>
      </div>
    </SettingsSection>
  )
}
