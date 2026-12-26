import { useEffect, useRef, useState } from 'react'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { CodeField } from './CodeField'
import { CopyButton } from './CopyButton'
import { QrCode } from './QrCode'
import { finishTotp, type TotpSetup } from './use-security'

const inGroups = (secret: string) => secret.match(/.{1,4}/g)!.join(' ')

interface Props {
  setup: TotpSetup
  onClose: () => void
}

export function AuthenticatorSetup({ setup, onClose }: Props) {
  const [code, setCode] = useState('')
  const fieldRef = useRef<HTMLInputElement>(null)
  const { run, busy, error, clearError } = useAction(async (typed: string) => {
    if (await finishTotp(setup.pending, typed)) onClose()
  })

  useEffect(() => {
    if (!error) return
    setCode('')
    fieldRef.current?.focus()
  }, [error])

  return (
    <form
      className="grid gap-5 pb-5"
      onSubmit={(event) => {
        event.preventDefault()
        void run(code)
      }}
    >
      <p className="text-fore-dim">
        用 Google Authenticator 這類驗證器 App 掃描，或輸入下面的金鑰，再填入它顯示的六位數字。開啟後，其他裝置會登出，要重新登入。
      </p>
      <div className="grid justify-items-center gap-4">
        <DreamButton as="a" href={setup.uri} variant="ghost" className="hidden w-full pointer-coarse:inline-flex">
          用驗證器 App 開啟
        </DreamButton>
        <QrCode text={setup.uri} label="驗證器的 QR Code" />
        <code className="text-center font-sans text-[0.9375rem] tracking-wider break-words select-all">
          {inGroups(setup.secret)}
        </code>
        <div className="flex flex-wrap justify-center">
          <CopyButton text={setup.secret} label="複製金鑰" />
        </div>
      </div>
      <CodeField
        ref={fieldRef}
        value={code}
        busy={busy}
        invalid={error !== null}
        onChange={(value) => {
          setCode(value)
          clearError()
        }}
        onComplete={run}
      />
      <ErrorText>{error}</ErrorText>
      <div className="actions">
        <DreamButton type="button" variant="quiet" onClick={onClose}>
          取消
        </DreamButton>
        <DreamButton loading={busy}>開啟兩步驟驗證</DreamButton>
      </div>
    </form>
  )
}
