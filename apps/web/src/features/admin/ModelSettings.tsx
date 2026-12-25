import { findModel, fitChoice, modelsFor, type ModelChoice, type ModelKind, type ModelOption } from '@dreamer/core'
import { useId } from 'react'
import { ChoiceGroup } from '../../shared/ui/ChoiceGroup'
import { CustomSelect } from '../../shared/ui/CustomSelect'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText, LoadError } from '../../shared/ui/Notice'
import { Spinner } from '../../shared/ui/Spinner'
import { useModels } from './use-models'

const kinds: { kind: ModelKind; label: string }[] = [
  { kind: 'text', label: '文字' },
  { kind: 'comic', label: '漫畫' },
  { kind: 'video', label: '影片' },
]

const optionLabels: Record<ModelOption, string> = {
  size: '圖片大小',
  ratio: '比例',
  seconds: '長度',
  resolution: '解析度',
  sound: '聲音',
}

const valueLabels: Record<string, string> = { auto: '自動', on: '有', off: '無' }

const valueLabel = (option: ModelOption, value: string) =>
  option === 'seconds' ? `${value} 秒` : (valueLabels[value] ?? value)

export function ModelSettings({ withKey = false }) {
  const { choices, loadError, reload, change, canSave, save, busy, saved, error } = useModels(withKey)

  return (
    <form
      aria-labelledby="models-heading"
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <div className="grid gap-3">
        <h2 id="models-heading" className="font-serif text-xl">
          AI 模型
        </h2>
        <p className="text-sm text-fore-dim">變更只影響之後的生成，費用依模型與選項而不同。</p>
      </div>
      {!choices && (loadError ? <LoadError error={loadError} onRetry={reload} /> : <Spinner />)}
      {choices && (
        <>
          {kinds.map(({ kind, label }) => (
            <ModelFields
              key={kind}
              kind={kind}
              label={label}
              choice={choices[kind]}
              withKey={withKey}
              onChange={(choice) => change(kind, choice)}
            />
          ))}
          <ErrorText>{error}</ErrorText>
          <div className="flex items-center gap-4">
            <DreamButton loading={busy} disabled={!canSave}>
              儲存模型
            </DreamButton>
            <span role="status" className="text-label text-fore-dim">
              {saved && '已儲存'}
            </span>
          </div>
        </>
      )}
    </form>
  )
}

interface ModelFieldsProps {
  kind: ModelKind
  label: string
  choice: ModelChoice
  withKey: boolean
  onChange: (choice: ModelChoice) => void
}

function ModelFields({ kind, label, choice, withKey, onChange }: ModelFieldsProps) {
  const id = useId()
  const { description, options } = findModel(kind, choice.model)
  const shown = (Object.keys(options) as ModelOption[]).filter((option) => options[option]!.length > 1)

  return (
    <section aria-labelledby={id} className="grid gap-4 border-t border-line pt-4">
      <h3 id={id} className="font-medium">
        {label}
      </h3>
      <div>
        <CustomSelect
          aria-label={`${label}模型`}
          value={choice.model}
          options={modelsFor(kind, withKey).map((model) => ({
            value: model.id,
            label: model.name,
            description: model.description,
          }))}
          onChange={(model) => onChange(fitChoice(kind, { ...choice, model }))}
          className="w-full max-w-sm"
          buttonClassName="w-full"
        />
        <p className="mt-1.5 text-label text-fore-dim">{description}</p>
      </div>
      {shown.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-4">
          {shown.map((option) => (
            <ChoiceGroup
              key={option}
              label={optionLabels[option]}
              value={choice.options[option]!}
              choices={options[option]!.map((value) => ({ value, label: valueLabel(option, value) }))}
              onChange={(value) => onChange({ ...choice, options: { ...choice.options, [option]: value } })}
            />
          ))}
        </div>
      )}
    </section>
  )
}
