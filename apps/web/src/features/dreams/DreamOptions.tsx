import type { DreamView } from '@dreamer/core'
import { ChoiceGroup } from '../../shared/ui/ChoiceGroup'
import { useCapabilities } from '../../stores/connection'
import { TagInput } from '../categories/TagInput'
import { kindChoices, visibilityChoices } from './dream-options'

type Options = Pick<DreamView, 'kind' | 'visibility' | 'tags'>

export function DreamOptions({ options, onChange }: { options: Options; onChange: (options: Partial<Options>) => void }) {
  const { visibility: canPublish } = useCapabilities()

  return (
    <div className="grid gap-6">
      {canPublish ? (
        <ChoiceGroup
          label="誰看得到"
          value={options.visibility}
          choices={visibilityChoices}
          onChange={(visibility) => onChange({ visibility })}
        />
      ) : (
        <p className="text-small text-fore-dim">這個夢存在你的 Google 雲端硬碟，只有你看得到。</p>
      )}
      <ChoiceGroup label="什麼時候夢見的" value={options.kind} choices={kindChoices} onChange={(kind) => onChange({ kind })} />
      <div>
        <span className="field-label">標籤</span>
        <TagInput selected={options.tags} onChange={(tags) => onChange({ tags })} />
      </div>
    </div>
  )
}
