import type { SecondStepMethod, SecurityView } from '@dreamer/core'
import { useEffect } from 'react'
import type { SecondStepAnswer } from '../../app/server-gateway'
import { Dialog } from '../../shared/ui/motion'
import { ErrorText, LoadError } from '../../shared/ui/Notice'
import { Spinner } from '../../shared/ui/Spinner'
import { useAction } from '../../shared/use-action'
import { signInProviders, type SignInIdentity } from '../auth/sign-in-providers'
import { PasskeyButton } from './PasskeyButton'
import { SecondStep } from './SecondStep'
import { useSecurityStore } from './security-store'
import { confirmIdentity, fetchConfirmationRequest, useSecurity } from './use-security'

const methodsOf = ({ totp, passkeys, recoveryCodesLeft }: SecurityView) =>
  [passkeys.length && 'passkey', totp && 'totp', recoveryCodesLeft && 'recovery'].filter(Boolean) as SecondStepMethod[]

export function ConfirmDialog() {
  const { data: security, error, reload } = useSecurity()
  const question = useSecurityStore((state) => state.question)
  const confirm = async (answer: SecondStepAnswer) => question?.answer(await confirmIdentity(answer))

  useEffect(() => () => useSecurityStore.getState().question?.answer(null), [])

  return (
    <Dialog open={question !== null} onClose={() => question?.answer(null)} title="確認是你" className="sm:max-w-sm">
      <p className="mb-5 text-small text-fore-dim">接下來 10 分鐘更改帳號安全時，不會再問一次。</p>
      {!security && (error ? <LoadError error={error} onRetry={reload} /> : <Spinner />)}
      {security?.twoStep && (
        <SecondStep methods={methodsOf(security)} requestPasskey={fetchConfirmationRequest} onAnswer={confirm} />
      )}
      {security?.twoStep === false && (
        <SignInAgain
          withPasskey={security.passkeys.length > 0}
          onConfirm={confirm}
          onIdentity={async (identity) => question?.answer(await confirmIdentity({ method: 'google', ...identity }))}
        />
      )}
    </Dialog>
  )
}

interface SignInAgainProps {
  withPasskey: boolean
  onConfirm: (answer: SecondStepAnswer) => Promise<void>
  onIdentity: (identity: SignInIdentity) => Promise<void>
}

function SignInAgain({ withPasskey, onConfirm, onIdentity }: SignInAgainProps) {
  const { run, busy, error } = useAction(onIdentity)

  return (
    <div className="grid justify-items-center gap-3 pb-5">
      {signInProviders.map(({ id, Button }) => (
        <Button key={id} onIdentity={run} />
      ))}
      {busy && <Spinner />}
      <ErrorText>{error}</ErrorText>
      {withPasskey && (
        <PasskeyButton
          label="使用通行密鑰"
          request={fetchConfirmationRequest}
          onPasskey={(passkey) => onConfirm({ method: 'passkey', passkey })}
        />
      )}
    </div>
  )
}
