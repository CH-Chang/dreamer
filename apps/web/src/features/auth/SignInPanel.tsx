import { lazy, Suspense } from 'react'
import { fetchPasskeyRequest } from '../../app/server-gateway'
import { isStandalone } from '../../platform/runtime'
import { Dialog } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { Spinner } from '../../shared/ui/Spinner'
import { useConnection } from '../../stores/connection'
import { PasskeyButton } from '../security/PasskeyButton'
import { SecondStep } from '../security/SecondStep'
import { ConsentDialog } from './ConsentDialog'
import { RegistrationDialog } from './RegistrationDialog'
import { signInProviders } from './sign-in-providers'
import { useSignIn } from './use-sign-in'

const DriveSignIn = lazy(() => import('../connection/DriveSignIn'))
const ChangeConnection = lazy(() => import('../connection/ChangeConnection'))

export function SignInPanel() {
  const mode = useConnection((state) => state.mode)

  return (
    <div className="space-y-3">
      <Suspense fallback={<Spinner />}>
        {mode === 'drive' ? <DriveSignIn /> : <ServerSignIn />}
        {isStandalone && <ChangeConnection />}
      </Suspense>
    </div>
  )
}

function ServerSignIn() {
  const { signIn, accept, answer, enterWithPasskey, pending, secondStep, notice, decline } = useSignIn()

  return (
    <div className="space-y-3">
      {signInProviders.map(({ id, Button }) => (
        <Button key={id} onIdentity={(identity) => signIn.run({ provider: id, ...identity })} />
      ))}
      {signIn.busy && <Spinner />}
      <ErrorText>{signIn.error ?? notice}</ErrorText>
      <PasskeyButton label="使用通行密鑰登入" request={fetchPasskeyRequest} onPasskey={enterWithPasskey} />
      <RegistrationDialog
        open={pending?.isNew === true}
        busy={accept.busy}
        error={accept.error}
        onAccept={accept.run}
        onCancel={decline}
      />
      <ConsentDialog
        open={pending?.isNew === false}
        busy={accept.busy}
        error={accept.error}
        onAccept={() => accept.run()}
        onDecline={decline}
      />
      <Dialog open={secondStep !== null} onClose={decline} title="再確認一次是你" className="sm:max-w-sm">
        {secondStep && (
          <SecondStep
            methods={secondStep.methods}
            requestPasskey={() => fetchPasskeyRequest(secondStep.ticket)}
            onAnswer={(given) => answer(secondStep.ticket, given)}
          />
        )}
      </Dialog>
    </div>
  )
}
