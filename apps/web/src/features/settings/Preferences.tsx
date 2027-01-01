import type { Language, User } from '@dreamer/core'
import { languageOptions } from '../../shared/languages'
import { ChoiceGroup, type Choice } from '../../shared/ui/ChoiceGroup'
import { CustomSelect } from '../../shared/ui/CustomSelect'
import { chooseMotion, useMotion, type MotionChoice } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { useCapabilities } from '../../stores/connection'
import { chooseTheme, useTheme, type ThemeChoice } from '../../stores/theme'
import { visibilityChoices } from '../dreams/dream-options'
import { chooseKeepsakes, useKeepsakeChoice, type KeepsakeChoice } from '../keepsakes/keepsake-setting'
import { updateUser } from '../me/use-profile-editor'
import { SettingsSection } from './SettingsSection'

const themeChoices: Choice<ThemeChoice>[] = [
  { value: 'system', label: '跟隨系統' },
  { value: 'light', label: '淺色' },
  { value: 'dark', label: '深色' },
]

const motionChoices: Choice<MotionChoice>[] = [
  { value: 'auto', label: '自動' },
  { value: 'full', label: '完整' },
  { value: 'reduced', label: '減少' },
]

const keepsakeChoices: Choice<KeepsakeChoice>[] = [
  { value: 'on', label: '顯示' },
  { value: 'off', label: '不顯示' },
]

export function Preferences({ user }: { user: User }) {
  const { run, busy, error } = useAction(updateUser)
  const { visibility } = useCapabilities()
  const theme = useTheme((state) => state.choice)
  const motion = useMotion()
  const keepsakes = useKeepsakeChoice((state) => state.choice)

  return (
    <SettingsSection title="偏好">
      <div className="mt-2 grid gap-6">
        <ChoiceGroup label="外觀" value={theme} choices={themeChoices} onChange={chooseTheme} />
        <div>
          <ChoiceGroup label="動畫" value={motion.choice} choices={motionChoices} onChange={chooseMotion} />
          {motion.choice === 'auto' && motion.isSlow && (
            <p className="mt-1 text-small text-fore-dim">這台裝置畫動畫比較吃力，已經自動減少。</p>
          )}
        </div>
        <div>
          <ChoiceGroup label="夢留下的東西" value={keepsakes} choices={keepsakeChoices} onChange={chooseKeepsakes} />
          <p className="mt-1 text-small text-fore-dim">依夢見的意象，在這台裝置上挑一本書、一首曲子或一件小事。</p>
        </div>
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
          />
          <p className="mt-1 text-small text-fore-dim">影響 AI 漫畫與影片的風格。</p>
        </div>
        <ErrorText>{error}</ErrorText>
      </div>
    </SettingsSection>
  )
}
