import { isGcpProject, type User } from '@dreamer/core'
import { useState } from 'react'
import { useAction } from '../../shared/use-action'
import { gateway, useSession } from '../../stores/session'

type AiSettings = Pick<User, 'ai_mode' | 'custom_gcp_project_id'>

const pick = ({ ai_mode, custom_gcp_project_id }: User): AiSettings => ({
  ai_mode,
  custom_gcp_project_id,
})

export function useAiSettings(user: User) {
  const [draft, setDraft] = useState(() => pick(user))
  const [saved, setSaved] = useState(false)
  const isCustom = draft.ai_mode === 'custom'
  const projectError = isCustom && !isGcpProject(draft.custom_gcp_project_id) ? '請填寫正確的 GCP 專案 ID' : null

  const { run, busy, error } = useAction(async () => {
    const patch = isCustom ? draft : { ai_mode: draft.ai_mode }
    useSession.getState().patchUser(pick(await gateway().users.update(patch)))
    setSaved(true)
  })

  return {
    draft,
    isCustom,
    isDirty: JSON.stringify(draft) !== JSON.stringify(pick(user)),
    projectError,
    canSave: !projectError,
    change: (patch: Partial<AiSettings>) => {
      setSaved(false)
      setDraft((current) => ({ ...current, ...patch }))
    },
    save: run,
    saving: busy,
    saved,
    error,
  }
}
