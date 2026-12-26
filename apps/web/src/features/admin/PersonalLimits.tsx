import type { ArtworkLimit } from '@dreamer/core'
import { useRef, useState } from 'react'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { kindName } from './kinds'
import { PersonalLimitForm } from './PersonalLimitForm'
import type { useRateLimits } from './use-rate-limits'

type Props = Pick<ReturnType<typeof useRateLimits>, 'personal' | 'remove'>

export function PersonalLimits({ personal, remove }: Props) {
  const [editing, setEditing] = useState<ArtworkLimit | 'new' | null>(null)
  const addRef = useRef<HTMLButtonElement>(null)
  const close = () => setEditing(null)
  const isNew = editing === 'new'

  return (
    <section aria-labelledby="personal-heading" className="grid gap-3">
      <h2 id="personal-heading" className="font-serif text-xl">
        個人上限
      </h2>
      <p className="text-sm text-fore-dim">設了以後，會取代那個人的系統預設。</p>
      {personal.length ? (
        <ul aria-label="個人上限" className="limit-rows">
          {personal.map((limit) => (
            <LimitRow
              key={limit.id}
              limit={limit}
              busy={remove.busy}
              onEdit={() => setEditing(limit)}
              onRemove={async () => {
                if (await remove.run(limit.id)) addRef.current?.focus()
              }}
            />
          ))}
        </ul>
      ) : (
        <p className="py-3 font-whisper text-fore-dim">還沒有個人上限</p>
      )}
      <ErrorText>{remove.error}</ErrorText>
      <DreamButton
        ref={addRef}
        type="button"
        variant="ghost"
        className="mt-1 md:justify-self-start"
        onClick={() => setEditing('new')}
      >
        新增個人上限
      </DreamButton>
      <Dialog
        open={editing !== null}
        onClose={close}
        title={isNew ? '新增個人上限' : '編輯個人上限'}
        className="sm:max-w-sm"
      >
        <PersonalLimitForm limit={isNew ? null : editing} onSaved={close} />
      </Dialog>
    </section>
  )
}

interface LimitRowProps {
  limit: ArtworkLimit
  busy: boolean
  onEdit: () => void
  onRemove: () => void
}

function LimitRow({ limit, busy, onEdit, onRemove }: LimitRowProps) {
  const [confirming, setConfirming] = useState(false)
  const name = limit.scope ? `@${limit.scope}` : '已離開的使用者'
  const subject = `${name} 的${kindName(limit.type)}上限`
  const removal = confirming ? '確定移除' : '移除'

  return (
    <li className="limit-row">
      <span className="limit-name">{name}</span>
      <Cell label="種類" value={kindName(limit.type)} />
      <Cell label="每日" value={limit.daily_limit} />
      <Cell label="每月" value={limit.monthly_limit} />
      <span className="limit-actions">
        {limit.scope && (
          <DreamButton type="button" variant="quiet" size="sm" aria-label={`編輯 ${subject}`} onClick={onEdit}>
            編輯
          </DreamButton>
        )}
        <DreamButton
          type="button"
          variant="quiet"
          size="sm"
          disabled={busy}
          aria-label={`${removal} ${subject}`}
          className={confirming ? 'text-warn' : ''}
          onBlur={() => setConfirming(false)}
          onClick={() => (confirming ? onRemove() : setConfirming(true))}
        >
          {removal}
        </DreamButton>
      </span>
    </li>
  )
}

const Cell = ({ label, value }: { label: string; value: string | number }) => (
  <span className="tabular-nums">
    <span className="limit-label">{label}</span> {value}
  </span>
)
