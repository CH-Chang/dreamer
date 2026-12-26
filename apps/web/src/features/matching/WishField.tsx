import type { Gender } from '@dreamer/core'
import { useState } from 'react'
import { Icon, type IconName } from '../../shared/motifs/Icon'
import { DreamButton } from '../../shared/ui/motion'
import { genderChoice } from './names'
import { Picks } from './Picks'

const meetable = (['female', 'male', 'nonbinary'] as const).map(genderChoice)

interface Props {
  label: string
  icon: IconName
  value: Gender[] | null
  // Read before the wish is switched on.
  notice?: string
  onChange: (value: Gender[] | null) => void
}

export function WishField({ label, icon, value, notice, onChange }: Props) {
  const [isAsking, setIsAsking] = useState(false)
  const [hasRead, setHasRead] = useState(!notice)

  return (
    <div className="grid gap-2">
      <label className="option">
        <input
          type="checkbox"
          checked={value !== null}
          onChange={() => {
            if (value) onChange(null)
            else if (hasRead) onChange([])
            else setIsAsking(true)
          }}
          className="tick"
        />
        <Icon name={icon} />
        {label}
      </label>
      {isAsking && (
        <div role="group" aria-label={`開啟${label}前`} className="mail-request">
          <p role="alert">{notice}</p>
          <div className="actions md:justify-start">
            <DreamButton type="button" variant="quiet" size="sm" onClick={() => setIsAsking(false)}>
              先不要
            </DreamButton>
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
          </div>
        </div>
      )}
      {value && (
        <Picks<Gender>
          label={`${label}的對象`}
          all={{ label: '所有人', icon: 'everyone' }}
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
