import type { DreamView, DreamPatch } from '@dreamer/core'
import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { NoticeError } from '../../shared/errors'
import { useAction } from '../../shared/use-action'
import { needsAiGuide } from '../../stores/ai-guide'
import { polishText } from './text-ai'
import { useUpdateDream } from './use-dream'

type Fields = Pick<DreamView, 'title' | 'description' | 'kind' | 'tags' | 'visibility'>

const names = ['title', 'description', 'kind', 'tags', 'visibility'] as const

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export function useDreamEditor(dream: DreamView, onClose: () => void) {
  // Edits are compared with the dream as it was opened, so a refresh behind the editor changes nothing here.
  const [original, setOriginal] = useState<Fields>(dream)
  const [fields, setFields] = useState(original)
  const latest = useRef(fields)
  const update = useUpdateDream(dream.id)

  const change = (patch: Partial<Fields>) => {
    latest.current = { ...latest.current, ...patch }
    setFields(latest.current)
  }

  const polish = useAction(async () => {
    const source = latest.current.description
    const polished = await polishText(source)
    if (latest.current.description !== source) throw new NoticeError('內文在潤飾時已變更，因此保留你的版本')
    change({ description: polished })
  })

  const save = async () => {
    const patch: DreamPatch = Object.fromEntries(
      names.filter((name) => !isSame(fields[name], original[name])).map((name) => [name, fields[name]]),
    )
    if (Object.keys(patch).length && !(await update.run(patch))) return
    flushSync(() => setOriginal(fields))
    onClose()
  }

  return {
    fields,
    change,
    append: (text: string) => change({ description: latest.current.description + text }),
    polish: () => {
      if (!needsAiGuide()) void polish.run()
    },
    polishing: polish.busy,
    save,
    isDirty: names.some((name) => !isSame(fields[name], original[name])),
    saving: update.busy,
    canSave: fields.description.trim() !== '' && !polish.busy,
    error: update.error ?? polish.error,
  }
}
