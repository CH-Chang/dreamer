import type { AiMode, User } from '@dreamer/core'
import { ChoiceGroup, type Choice } from '../../shared/ui/ChoiceGroup'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { useCapabilities } from '../../stores/connection'
import { AiAccess } from '../ai-access/AiAccess'
import { updateUser } from '../me/use-profile-editor'
import { SettingsSection } from './SettingsSection'

const modes: Choice<AiMode>[] = [
  { value: 'system', label: '系統提供的額度', hint: '使用夢貘每天與每月的免費次數。' },
  { value: 'custom', label: '我的 Google 帳號', hint: '費用由你的帳號支付，不占用系統額度。' },
]

export function AiSettings({ user }: { user: User }) {
  const { run, busy, error } = useAction(updateUser)
  const { systemAi } = useCapabilities()

  return (
    <SettingsSection title="AI">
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
      {(!systemAi || user.ai_mode === 'custom') && <AiAccess user={user} />}
    </SettingsSection>
  )
}
