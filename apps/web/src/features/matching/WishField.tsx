import type { Gender } from '@dreamer/core'
import { useState } from 'react'
import { DreamButton } from '../../shared/ui/motion'
import { genderNames } from './names'
import { Picks } from './Picks'

const meetable = (['female', 'male', 'nonbinary'] as const).map((value) => ({ value, label: genderNames[value] }))

interface Props {
  label: string
  value: Gender[] | null
  // Read before the wish is switched on.
  notice?: string
  onChange: (value: Gender[] | null) => void
}

export function WishField({ label, value, notice, onChange }: Props) {
  const [isAsking, setIsAsking] = useState(false)
  const [hasRead, setHasRead] = useState(!notice)

  return (
    <div className="grid gap-2">
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={value !== null}
          onChange={() => {
            if (value) onChange(null)
            else if (hasRead) onChange([])
            else setIsAsking(true)
          }}
          className="size-4.5 flex-none accent-accent"
        />
        {label}
      </label>
      {isAsking && (
        <div role="group" aria-label={`開啟${label}前`} className="mail-request">
          <p role="alert">{notice}</p>
          <div className="flex flex-wrap gap-2">
            <DreamButton
              type="button"
              size="sm"
              onClick={() => {
                setHasRead(true)
                setIsAsking(false)
                onChange([])
              }}
            >
              知道了，開啟
            </DreamButton>
            <DreamButton type="button" variant="quiet" size="sm" onClick={() => setIsAsking(false)}>
              先不要
            </DreamButton>
          </div>
        </div>
      )}
      {value && (
        <Picks<Gender>
          label={`${label}的對象`}
          all="所有人"
          choices={meetable}
          picked={value}
          onPick={(gender) =>
            onChange(value.includes(gender) ? value.filter((other) => other !== gender) : [...value, gender])
          }
          onAll={() => onChange([])}
        />
      )}
    </div>
  )
}
