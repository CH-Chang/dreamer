import { MAX_PASSKEY_NAME_LENGTH, type PasskeyView } from '@dreamer/core'
import { useState } from 'react'
import { localDate } from '../../shared/dates'
import { Icon } from '../../shared/motifs'
import { Dialog, DreamButton, IconButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { Confirm } from '../messages/DialogParts'
import { removePasskey, renamePasskey } from './use-security'

interface Props {
  passkeys: PasskeyView[]
  endsTwoStep: boolean
}

export function PasskeyList({ passkeys, endsTwoStep }: Props) {
  const [step, setStep] = useState<{ kind: 'rename' | 'remove'; passkey: PasskeyView } | null>(null)
  const close = () => setStep(null)

  return (
    <>
      <ul aria-label="通行密鑰" className="grid gap-2">
        {passkeys.map((passkey) => (
          <li key={passkey.id} className="flex items-center gap-1">
            <span className="min-w-0 flex-1">
              <span className="block text-[0.9375rem] wrap-anywhere">{passkey.name}</span>
              <span className="block text-label text-fore-dim">
                {passkey.used_at ? `上次使用 ${localDate(passkey.used_at)}` : `新增於 ${localDate(passkey.created_at)}`}
              </span>
            </span>
            <IconButton label={`重新命名 ${passkey.name}`} onClick={() => setStep({ kind: 'rename', passkey })}>
              <Icon name="edit" />
            </IconButton>
            <IconButton label={`移除 ${passkey.name}`} onClick={() => setStep({ kind: 'remove', passkey })}>
              <Icon name="trash" />
            </IconButton>
          </li>
        ))}
      </ul>
      <Dialog open={step?.kind === 'rename'} onClose={close} title="重新命名" className="sm:max-w-sm">
        {step && <RenameForm passkey={step.passkey} onClose={close} />}
      </Dialog>
      <Dialog open={step?.kind === 'remove'} onClose={close} title="移除通行密鑰" className="sm:max-w-sm">
        {step && (
          <Confirm
            text={
              endsTwoStep
                ? '這是最後一種驗證方式。移除後，兩步驟驗證會一起關閉，備用碼也會失效。'
                : `「${step.passkey.name}」不能再用來登入。存在裝置裡的那一份，請到裝置的密碼管理員刪除。`
            }
            action="移除"
            onConfirm={async () => {
              await removePasskey(step.passkey.id)
              close()
            }}
            onCancel={close}
          />
        )}
      </Dialog>
    </>
  )
}

function RenameForm({ passkey, onClose }: { passkey: PasskeyView; onClose: () => void }) {
  const [name, setName] = useState(passkey.name)
  const { run, busy, error } = useAction(async () => {
    await renamePasskey(passkey.id, name.trim())
    onClose()
  })

  return (
    <form
      className="grid gap-5 pb-5"
      onSubmit={(event) => {
        event.preventDefault()
        void run()
      }}
    >
      <div>
        <label htmlFor="passkey-name" className="field-label">
          名稱
        </label>
        <input
          id="passkey-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={MAX_PASSKEY_NAME_LENGTH}
          autoComplete="off"
          data-autofocus
          className="field"
        />
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="actions">
        <DreamButton type="button" variant="quiet" onClick={onClose}>
          取消
        </DreamButton>
        <DreamButton loading={busy} disabled={!name.trim()}>
          儲存
        </DreamButton>
      </div>
    </form>
  )
}
