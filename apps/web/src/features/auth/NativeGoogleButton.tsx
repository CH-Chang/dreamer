import { fetchSignInNonce } from '../../app/server-gateway'
import { useAction } from '../../shared/use-action'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import type { SignInButtonProps } from './sign-in-providers'

export function NativeGoogleButton({ onIdentity }: SignInButtonProps) {
  const { run, busy, error } = useAction(async () => {
    const { signInWithGoogle } = await import('../../platform/native/google')
    const { nonce, bound } = await fetchSignInNonce()
    onIdentity({ credential: await signInWithGoogle(bound), nonce })
  })

  return (
    <div>
      <DreamButton type="button" loading={busy} onClick={run}>
        使用 Google 登入
      </DreamButton>
      <ErrorText>{error}</ErrorText>
    </div>
  )
}
