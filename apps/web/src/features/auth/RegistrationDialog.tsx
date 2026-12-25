import { suggestHandle, type Language } from '@dreamer/core'
import { useState } from 'react'
import { detectLanguage, languageOptions } from '../../shared/languages'
import { CustomSelect } from '../../shared/ui/CustomSelect'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { HandleField } from '../people/HandleField'
import { useHandleField } from '../people/use-handle-field'
import { ConsentCheckbox } from './ConsentCheckbox'
import type { Registration } from './use-sign-in'

interface Props {
  open: boolean
  busy: boolean
  error: string | null
  onAccept: (registration: Registration) => void
  onCancel: () => void
}

export function RegistrationDialog({ open, onCancel, ...form }: Props) {
  return (
    <Dialog open={open} onClose={onCancel} title="個人資料保護聲明與隱私權條款">
      <RegistrationForm onCancel={onCancel} {...form} />
    </Dialog>
  )
}

function RegistrationForm({ busy, error, onAccept, onCancel }: Omit<Props, 'open'>) {
  const [agreed, setAgreed] = useState(false)
  const [language, setLanguage] = useState(detectLanguage)
  const handleField = useHandleField(suggestHandle)

  return (
    <form
      className="space-y-6 pb-5"
      onSubmit={(event) => {
        event.preventDefault()
        onAccept({ handle: handleField.handle, language })
      }}
    >
      <p className="text-[0.9375rem] text-fore-dim">
        夢貘會保存你的登入資料、夢境、留言和設定。公開的夢任何人都看得到，私人的夢只有你能看。
      </p>
      <HandleField field={handleField} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="registration-language-select" className="text-label text-fore-dim">
          偏好語言
        </label>
        <CustomSelect<Language>
          id="registration-language-select"
          value={language}
          onChange={setLanguage}
          options={languageOptions}
          className="w-44"
        />
      </div>
      <ConsentCheckbox checked={agreed} onChange={setAgreed} />
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap justify-end gap-3 max-sm:*:flex-1">
        <DreamButton type="button" variant="quiet" onClick={onCancel} disabled={busy}>
          取消
        </DreamButton>
        <DreamButton loading={busy} disabled={!agreed || handleField.availability !== 'free'}>
          同意條款並完成註冊
        </DreamButton>
      </div>
    </form>
  )
}
