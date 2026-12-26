import { useEffect, useState } from 'react'
import { DiaryTrashedError, type OpenDriveOptions } from '../../app/drive-gateway'
import { connectDrive } from '../../app/drive-session'
import { prepareGoogle } from '../../app/google-access'
import { signOut } from '../../app/sign-out'
import { asksForConsent } from '../../shared/errors'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { Phrases } from '../../shared/ui/Phrases'
import { useAction } from '../../shared/use-action'
import { ConsentDialog } from '../auth/ConsentDialog'

export default function DriveSignIn() {
  const [trashed, setTrashed] = useState(false)
  const [pending, setPending] = useState<OpenDriveOptions | null>(null)
  const { run, busy, error, clearError } = useAction(async (options: OpenDriveOptions) => {
    setTrashed(false)
    try {
      await connectDrive(options)
    } catch (failure) {
      if (asksForConsent(failure)) return setPending(options)
      setTrashed(failure instanceof DiaryTrashedError)
      throw failure
    }
  })

  useEffect(() => {
    prepareGoogle().catch(() => undefined)
  }, [])

  return (
    <div className="grid justify-items-start gap-3">
      <p className="text-small text-fore-dim">
        <Phrases>夢會存進你的試算表「夢貘日記」，只有你看得到。夢貘只能存取自己建立的檔案。</Phrases>
      </p>
      <DreamButton type="button" loading={busy} onClick={() => run({})}>
        連接 Google Drive
      </DreamButton>
      {!pending && <ErrorText>{error}</ErrorText>}
      {trashed && (
        <DreamButton type="button" variant="ghost" onClick={() => run({ replaceTrashed: true })}>
          建立新的日記
        </DreamButton>
      )}
      <ConsentDialog
        open={pending !== null}
        busy={busy}
        error={error}
        onAccept={() => run({ ...pending, acceptedTerms: true })}
        onDecline={() => {
          if (busy) return
          setPending(null)
          clearError()
          void signOut()
        }}
      />
    </div>
  )
}
