import type { PublicAuthor } from '@dreamer/core'
import { useId } from 'react'
import { OmenAvatar } from '../../shared/motifs'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useCommentForm } from './use-comment-form'

interface Props {
  label: string
  place: string
  participants: PublicAuthor[]
  autoFocus?: boolean
  onSubmit: (content: string) => Promise<void>
  onCancel?: () => void
}

export function CommentForm({ label, place, participants, autoFocus, onSubmit, onCancel }: Props) {
  const listId = useId()
  const form = useCommentForm(place, participants, onSubmit)
  const isOpen = form.matches.length > 0

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        void form.submit()
      }}
    >
      <div className="relative">
        <textarea
          ref={form.inputRef}
          aria-label={label}
          aria-autocomplete="list"
          aria-controls={isOpen ? listId : undefined}
          aria-activedescendant={isOpen ? `${listId}-${form.active}` : undefined}
          value={form.text}
          onChange={form.onChange}
          onKeyDown={form.onKeyDown}
          onBlur={form.closeMentions}
          readOnly={form.submitting}
          autoFocus={autoFocus}
          rows={2}
          placeholder="輸入 @ 可以提及對方"
          className="field resize-y"
        />
        {isOpen && (
          <ul
            id={listId}
            role="listbox"
            aria-label="提及對象"
            className="menu absolute inset-x-0 top-full z-20 mt-1 max-h-52"
          >
            {form.matches.map((participant, index) => (
              <li
                key={participant.handle}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === form.active}
                data-active={index === form.active || undefined}
                onMouseDown={(event) => event.preventDefault()}
                onPointerMove={() => form.setActive(index)}
                onClick={() => form.mention(participant)}
                className="menu-item"
              >
                <OmenAvatar
                  seed={participant.handle}
                  src={participant.avatar_url || undefined}
                  name={participant.name}
                  size={24}
                />
                {participant.name}
                <span className="text-label text-fore-dim">@{participant.handle}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ErrorText>{form.error}</ErrorText>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <DreamButton type="button" variant="quiet" size="sm" onClick={onCancel}>
            取消
          </DreamButton>
        )}
        <DreamButton variant="ghost" size="sm" loading={form.submitting} disabled={!form.text.trim()}>
          送出
        </DreamButton>
      </div>
    </form>
  )
}
