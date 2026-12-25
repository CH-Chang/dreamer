import { fitChoice, type ModelChoice, type ModelChoices, type ModelKind } from '@dreamer/core'
import { useState } from 'react'
import { changeResource, useResource } from '../../shared/resource'
import { useAction } from '../../shared/use-action'
import { gateway } from '../../stores/session'

const KEY = 'models'

const isSame = (one: ModelChoice, other: ModelChoice) => {
  const options = Object.entries(one.options)
  return (
    one.model === other.model && options.every(([option, value]) => other.options[option as keyof typeof other.options] === value)
  )
}

export function useModels(withKey: boolean) {
  const { data: stored, error: loadError, reload } = useResource(KEY, () => gateway().models.list())
  const [edited, setEdited] = useState<Partial<ModelChoices>>({})
  const [saved, setSaved] = useState(false)

  const data = stored && {
    text: fitChoice('text', stored.text, withKey),
    comic: fitChoice('comic', stored.comic, withKey),
    video: fitChoice('video', stored.video, withKey),
  }
  const changed = (Object.entries(edited) as [ModelKind, ModelChoice][]).filter(
    ([kind, choice]) => data && !isSame(choice, data[kind]),
  )

  const { run, busy, error } = useAction(async () => {
    for (const [kind, choice] of changed) {
      const kept = await gateway().models.save(kind, choice)
      changeResource<ModelChoices>(KEY, (choices) => ({ ...choices, [kind]: kept }))
    }
    setEdited({})
    setSaved(true)
  })

  return {
    choices: data && { ...data, ...edited },
    loadError,
    reload,
    change: (kind: ModelKind, choice: ModelChoice) => {
      setSaved(false)
      setEdited((current) => ({ ...current, [kind]: choice }))
    },
    canSave: changed.length > 0,
    save: run,
    busy,
    saved,
    error,
  }
}
