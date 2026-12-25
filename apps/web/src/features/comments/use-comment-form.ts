import type { PublicAuthor } from '@dreamer/core'
import { useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { isComposing } from '../../shared/ui/isComposing'
import { useOverlay } from '../../shared/ui/use-overlay'
import { useAction } from '../../shared/use-action'
import { onAccountChange } from '../../stores/session'
import { completeMention, findMentionQuery, type MentionQuery } from './mentions'

const unsent = new Map<string, string>()

onAccountChange(() => unsent.clear())

export function useCommentForm(place: string, participants: PublicAuthor[], onSubmit: (content: string) => Promise<void>) {
  const [text, setText] = useState(unsent.get(place) ?? '')
  const [query, setQuery] = useState<MentionQuery | null>(null)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const write = (value: string) => {
    unsent.set(place, value)
    setText(value)
  }

  const wanted = query?.text.toLowerCase()
  const matches =
    wanted === undefined
      ? []
      : participants.filter(({ handle, name }) => [handle, name].some((part) => part.toLowerCase().includes(wanted)))

  useOverlay(matches.length > 0, () => setQuery(null))

  const submission = useAction(async () => {
    await onSubmit(text.trim())
    write('')
    setQuery(null)
  })

  const mention = ({ handle }: PublicAuthor) => {
    if (!query) return
    const completed = completeMention(text, query, handle)
    flushSync(() => {
      write(completed.text)
      setQuery(null)
    })
    const input = inputRef.current!
    input.focus()
    input.setSelectionRange(completed.caret, completed.caret)
  }

  const onChange = ({ target }: ChangeEvent<HTMLTextAreaElement>) => {
    write(target.value)
    setQuery(findMentionQuery(target.value, target.selectionStart))
    setActive(0)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (isComposing(event)) return
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      if (text.trim()) void submission.run()
    } else if (!matches.length) return
    else if (event.key === 'ArrowDown') setActive(Math.min(active + 1, matches.length - 1))
    else if (event.key === 'ArrowUp') setActive(Math.max(active - 1, 0))
    else if (event.key === 'Enter' || event.key === 'Tab') mention(matches[active])
    else return
    event.preventDefault()
  }

  return {
    text,
    inputRef,
    onChange,
    onKeyDown,
    closeMentions: () => setQuery(null),
    matches,
    active,
    setActive,
    mention,
    submit: submission.run,
    submitting: submission.busy,
    error: submission.error,
  }
}
