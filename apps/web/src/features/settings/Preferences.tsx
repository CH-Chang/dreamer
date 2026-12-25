import type { Language, User } from '@dreamer/core'
import { languageOptions } from '../../shared/languages'
import { ChoiceGroup } from '../../shared/ui/ChoiceGroup'
import { CustomSelect } from '../../shared/ui/CustomSelect'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { useCapabilities } from '../../stores/connection'
import { visibilityChoices } from '../dreams/dream-options'
import { updateUser } from '../me/use-profile-editor'
import { SettingsSection } from './SettingsSection'

export function Preferences({ user }: { user: User }) {
  const { run, busy, error } = useAction(updateUser)
  const { visibility } = useCapabilities()

  return (
    <SettingsSection title="偏好">
      {visibility && (
        <ChoiceGroup
          label="新的夢，預設誰看得到"
          value={user.default_visibility}
          choices={visibilityChoices}
          disabled={busy}
          onChange={(default_visibility) => run({ default_visibility })}
        />
      )}
      <div>
        <label htmlFor="language" className="field-label">
          偏好語言
        </label>
        <CustomSelect<Language>
          id="language"
          value={user.language}
          onChange={(language) => run({ language })}
          options={languageOptions}
          disabled={busy}
          className="w-48"
        />
        <p className="mt-1.5 text-label text-fore-dim">影響 AI 漫畫與影片的風格。</p>
      </div>
      <ErrorText>{error}</ErrorText>
    </SettingsSection>
  )
}
