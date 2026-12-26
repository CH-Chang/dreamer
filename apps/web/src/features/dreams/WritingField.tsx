import { MAX_TEXT_LENGTH } from '@dreamer/core'
import { useId, type ComponentProps } from 'react'
import { sceneBus } from '../../shared/engraving'
import { fullness, writtenPhase } from '../calendar/moon-phase'
import { PhaseMoon } from '../calendar/PhaseMoon'

type Props = Omit<ComponentProps<'textarea'>, 'value' | 'onChange'> & {
  value: string
  onChange: (text: string) => void
}

export function WritingField({ value, onChange, ...rest }: Props) {
  const id = useId()

  return (
    <div>
      <label htmlFor={id} className="field-label">
        夢境內容
      </label>
      <textarea
        id={id}
        value={value}
        onChange={({ target }) => {
          onChange(target.value)
          const { left, width, bottom } = target.getBoundingClientRect()
          sceneBus.pulse(left + Math.random() * width, bottom, 0.25)
        }}
        maxLength={MAX_TEXT_LENGTH}
        {...rest}
        className="field writing-field"
      />
    </div>
  )
}

export function TextPhase({ text }: { text: string }) {
  const fill = fullness(text)
  return (
    <p className="text-phase">
      <PhaseMoon phase={fill / 2} />
      {writtenPhase(fill)}
    </p>
  )
}
