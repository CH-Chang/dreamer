import type { AiMode, User } from '@dreamer/core'
import { lazy, Suspense } from 'react'
import { ChoiceGroup, type Choice } from '../../shared/ui/ChoiceGroup'
import { ErrorText } from '../../shared/ui/Notice'
import { Spinner } from '../../shared/ui/Spinner'
import { useAction } from '../../shared/use-action'
import { useAiKey } from '../../stores/ai-key'
import { useCapabilities } from '../../stores/connection'
import { AiAccess } from '../ai-access/AiAccess'
import { updateUser } from '../me/use-profile-editor'
import { SheetRow } from './SheetRow'

const ModelSettings = lazy(() => import('../admin/ModelSettings').then((page) => ({ default: page.ModelSettings })))

const modes: Choice<AiMode>[] = [
  { value: 'system', label: '系統提供的額度', hint: '使用夢貘每天與每月的免費次數。' },
  { value: 'custom', label: '我的 Google 帳號', hint: '費用由你的帳號支付，不占用系統額度。' },
]

export function AiSettings({ user }: { user: User }) {
  const { run, busy, error } = useAction(updateUser)
  const { systemAi } = useCapabilities()
  const withKey = useAiKey((state) => state.key !== null)
  const isOwn = !systemAi || user.ai_mode === 'custom'
  const isReady = withKey || Boolean(user.custom_gcp_project_id)

  return (
    <>
      <SheetRow icon="spark" label="AI 帳號" value={isOwn ? (isReady ? '我的帳號' : '還沒設定') : '系統額度'}>
        {systemAi && (
          <ChoiceGroup
            label="AI 執行模式"
            value={user.ai_mode}
            choices={modes}
            disabled={busy}
            onChange={(ai_mode) => run({ ai_mode })}
          />
        )}
        <ErrorText>{error}</ErrorText>
        {isOwn && <AiAccess user={user} />}
      </SheetRow>
      {!systemAi && isReady && (
        <SheetRow icon="settings" label="AI 模型">
          <Suspense fallback={<Spinner />}>
            <ModelSettings withKey={withKey} />
          </Suspense>
        </SheetRow>
      )}
    </>
  )
}
