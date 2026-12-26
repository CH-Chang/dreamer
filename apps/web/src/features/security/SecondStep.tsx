import type { SecondStepMethod } from '@dreamer/core'
import { useEffect, useRef, useState } from 'react'
import type { SecondStepAnswer } from '../../app/server-gateway'
import { getPasskey, type PasskeyRequest } from '../../platform/passkeys'
import { Icon } from '../../shared/motifs'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { ContactLink } from '../legal/ContactLink'
import { CodeField } from './CodeField'
import { usePasskeysAvailable } from './use-security'

const names: Record<SecondStepMethod, string> = {
  passkey: '通行密鑰',
  totp: '驗證器 App',
  recovery: '備用碼',
}
const order: SecondStepMethod[] = ['passkey', 'totp', 'recovery']

interface Props {
  methods: SecondStepMethod[]
  requestPasskey: () => Promise<PasskeyRequest>
  onAnswer: (answer: SecondStepAnswer) => Promise<void>
}

export function SecondStep({ methods, requestPasskey, onAnswer }: Props) {
  const [chosen, setChosen] = useState<SecondStepMethod | null>(null)
  const [code, setCode] = useState('')
  const available = usePasskeysAvailable()
  const fieldRef = useRef<HTMLInputElement>(null)
  const present = useRef(true)
  const usable = order.filter((method) => methods.includes(method) && (method !== 'passkey' || available))
  const method = chosen ?? usable[0]

  const { run, busy, error, clearError } = useAction(async (typed: string) => {
    if (!method) return
    if (method !== 'passkey') return onAnswer({ method, code: typed })
    const passkey = await getPasskey(await requestPasskey())
    if (passkey && present.current) await onAnswer({ method, passkey })
  })

  useEffect(() => {
    present.current = true
    return () => {
      present.current = false
    }
  }, [])

  useEffect(() => {
    if (!error) return
    if (method === 'totp') setCode('')
    fieldRef.current?.focus()
  }, [error, method])

  useEffect(() => {
    if (chosen) fieldRef.current?.focus()
  }, [chosen])

  return (
    <form
      className="grid gap-5 pb-5"
      onSubmit={(event) => {
        event.preventDefault()
        void run(code)
      }}
    >
      {!method && <p>這台裝置不能使用通行密鑰，請換到存有通行密鑰的裝置。</p>}
      {method === 'passkey' && <p className="text-fore-dim">用指紋、臉或螢幕鎖確認是你。</p>}
      {method === 'totp' && (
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
      )}
      {method === 'recovery' && (
        <div>
          <label htmlFor="recovery-code" className="field-label">
            備用碼
          </label>
          <input
            ref={fieldRef}
            id="recovery-code"
            value={code}
            onChange={(event) => {
              setCode(event.target.value)
              clearError()
            }}
            required
            readOnly={busy}
            aria-invalid={error !== null}
            aria-describedby="recovery-hint"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            data-autofocus
            className="field tracking-wider"
          />
          <p id="recovery-hint" className="mt-1.5 text-label text-fore-dim">
            每一組只能用一次。
          </p>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
      {method && (
        <DreamButton
          loading={busy}
          icon={method === 'passkey' && <Icon name="key" />}
          data-autofocus={method === 'passkey' || undefined}
        >
          {method === 'passkey' ? '使用通行密鑰' : '繼續'}
        </DreamButton>
      )}
      {usable.length > 1 && (
        <div className="flex flex-wrap justify-center gap-x-3">
          {usable
            .filter((other) => other !== method)
            .map((other) => (
              <DreamButton
                key={other}
                type="button"
                variant="quiet"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setChosen(other)
                  setCode('')
                  clearError()
                }}
              >
                改用{names[other]}
              </DreamButton>
            ))}
        </div>
      )}
      {(!method || method === 'recovery') && (
        <p className="border-t border-line pt-4 text-label text-fore-dim">
          驗證器和通行密鑰都不在了，就只能用備用碼。備用碼也沒有時，夢貘無法替你關閉兩步驟驗證。有問題請來信{' '}
          <ContactLink />。
        </p>
      )}
    </form>
  )
}
