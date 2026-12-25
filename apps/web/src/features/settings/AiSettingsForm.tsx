import type { AiMode, User } from '@dreamer/core'
import { ChoiceGroup, type Choice } from '../../shared/ui/ChoiceGroup'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { UnsavedGuard } from '../../shared/ui/UnsavedGuard'
import { useCapabilities } from '../../stores/connection'
import { SettingsSection } from './SettingsSection'
import { useAiSettings } from './use-ai-settings'

const modes: Choice<AiMode>[] = [
  { value: 'system', label: '系統提供的額度', hint: '使用夢貘每天與每月的免費次數。' },
  { value: 'custom', label: '我的 GCP 專案', hint: '費用由你的專案支付，不占用系統額度。' },
]

export function AiSettingsForm({ user }: { user: User }) {
  const settings = useAiSettings(user)
  const { draft, change } = settings
  const { systemAi } = useCapabilities()

  return (
    <SettingsSection title="AI">
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault()
          void settings.save()
        }}
      >
        {systemAi ? (
          <ChoiceGroup
            label="AI 執行模式"
            value={draft.ai_mode}
            choices={modes}
            onChange={(ai_mode) => change({ ai_mode })}
          />
        ) : (
          <p className="text-sm text-fore-dim">命名、潤飾和作品由你自己的 GCP 專案製作，費用由你的專案支付。</p>
        )}
        {settings.isCustom && (
          <div>
            <label htmlFor="gcp-project" className="field-label">
              GCP 專案 ID
            </label>
            <input
              id="gcp-project"
              value={draft.custom_gcp_project_id}
              onChange={(event) => change({ custom_gcp_project_id: event.target.value.trim() })}
              aria-invalid={draft.custom_gcp_project_id !== '' && settings.projectError !== null}
              aria-describedby="gcp-project-hint"
              placeholder="my-project-123"
              autoComplete="off"
              className="field"
            />
            <p id="gcp-project-hint" className="mt-1.5 text-label text-fore-dim">
              {settings.projectError ?? '專案需要先啟用 Vertex AI。使用時 Google 會請你授權。'}
            </p>
          </div>
        )}
        <UnsavedGuard when={settings.isDirty} />
        <ErrorText>{settings.error}</ErrorText>
        <div className="flex items-center gap-4">
          <DreamButton loading={settings.saving} disabled={!settings.canSave}>
            儲存
          </DreamButton>
          <span role="status" className="text-label text-fore-dim">
            {settings.saved && '已儲存'}
          </span>
        </div>
      </form>
    </SettingsSection>
  )
}
