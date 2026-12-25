import { lazy, Suspense } from 'react'
import { isStandalone } from '../../platform/runtime'
import { ErrorText } from '../../shared/ui/Notice'
import { Spinner } from '../../shared/ui/Spinner'
import { useConnection } from '../../stores/connection'
import { ConsentDialog } from './ConsentDialog'
import { RegistrationDialog } from './RegistrationDialog'
import { signInProviders } from './sign-in-providers'
import { useSignIn } from './use-sign-in'

const DriveSignIn = lazy(() => import('../connection/DriveSignIn'))
const ChangeConnection = lazy(() => import('../connection/ChangeConnection'))

export function SignInPanel() {
  const mode = useConnection((state) => state.mode)

  return (
    <div className="max-w-sm space-y-3">
      <Suspense fallback={<Spinner />}>
        {mode === 'drive' ? <DriveSignIn /> : <ServerSignIn />}
        {isStandalone && <ChangeConnection />}
      </Suspense>
    </div>
  )
}

function ServerSignIn() {
  const { signIn, accept, pending, decline } = useSignIn()

  return (
    <div className="space-y-3">
      {signInProviders.map(({ id, Button }) => (
        <Button key={id} onIdentity={(identity) => signIn.run({ provider: id, ...identity })} />
      ))}
      {signIn.busy && <Spinner />}
      <ErrorText>{signIn.error}</ErrorText>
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
    </div>
  )
}
