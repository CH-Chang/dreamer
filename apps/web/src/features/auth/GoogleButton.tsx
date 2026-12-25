import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { Spinner } from '../../shared/ui/Spinner'
import type { SignInButtonProps } from './sign-in-providers'
import { useGoogleButton } from './use-google-button'

export function GoogleButton({ onIdentity }: SignInButtonProps) {
  const { buttonRef, ready, error, retry } = useGoogleButton(onIdentity)

  return (
    <div>
      <div ref={buttonRef} style={{ colorScheme: 'light' }} className="min-h-11" />
      {!ready && !error && <Spinner />}
      <ErrorText>{error}</ErrorText>
      {error && (
        <DreamButton type="button" variant="ghost" onClick={retry}>
          重試
        </DreamButton>
      )}
    </div>
  )
}
