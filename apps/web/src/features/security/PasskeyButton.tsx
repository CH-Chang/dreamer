import { getPasskey, type PasskeyAnswer, type PasskeyRequest } from '../../platform/passkeys'
import { Icon } from '../../shared/motifs'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { usePasskeysAvailable } from './use-security'

interface Props {
  label: string
  request: () => Promise<PasskeyRequest>
  onPasskey: (passkey: PasskeyAnswer) => Promise<void>
}

export function PasskeyButton({ label, request, onPasskey }: Props) {
  const available = usePasskeysAvailable()
  const { run, busy, error } = useAction(async () => {
    const passkey = await getPasskey(await request())
    if (passkey) await onPasskey(passkey)
  })
  if (!available) return null

  return (
    <div>
      <DreamButton
        type="button"
        variant="quiet"
        loading={busy}
        onClick={run}
        icon={<Icon name="key" />}
        className="w-full max-w-70"
      >
        {label}
      </DreamButton>
      <ErrorText>{error}</ErrorText>
    </div>
  )
}
