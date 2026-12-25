import { lazy, Suspense, useEffect, useEffectEvent, type ReactNode } from 'react'
import { signOut } from '../../app/sign-out'
import { needsIntroduction, useMicrophone } from '../../platform/native/microphone'
import { BakuMark } from '../../shared/scene'
import { DreamButton } from '../../shared/ui/motion'
import { useAction } from '../../shared/use-action'
import { useConnection } from '../../stores/connection'
import { useSession } from '../../stores/session'
import { restoreSession } from '../connection/restore-session'

const ConnectionSetup = lazy(() => import('../connection/ConnectionSetup'))
const MicrophoneIntro = lazy(() => import('../microphone/MicrophoneIntro'))
const AiStep = lazy(() => import('../ai-access/AiStep'))

export function SessionGate({ children }: { children: ReactNode }) {
  const restoring = useSession((state) => state.status === 'restoring')
  const isConnected = useConnection((state) => state.mode !== null)
  const introducesMicrophone = useMicrophone(needsIntroduction)
  const offersAi = useConnection(({ mode, aiOffered }) => mode === 'drive' && !aiOffered)
  const isSignedIn = useSession((state) => state.user !== null)
  const { run, busy, error } = useAction(restoreSession)
  const restore = useEffectEvent(run)

  useEffect(() => {
    if (restoring && isConnected) void restore()
  }, [restoring, isConnected])

  if (!isConnected) {
    return (
      <Suspense>
        <ConnectionSetup />
      </Suspense>
    )
  }

  if (introducesMicrophone) {
    return (
      <Suspense>
        <MicrophoneIntro />
      </Suspense>
    )
  }

  if (offersAi && isSignedIn) {
    return (
      <Suspense>
        <AiStep />
      </Suspense>
    )
  }

  if (!restoring) return children

  return (
    <main className="safe-x mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 text-center">
      <BakuMark className="w-32 text-accent" />
      {error ? (
        <>
          <p role="alert">{error}</p>
          <div className="flex gap-3">
            <DreamButton type="button" loading={busy} onClick={() => run()}>
              重試
            </DreamButton>
            <DreamButton type="button" variant="ghost" onClick={() => signOut()}>
              重新登入
            </DreamButton>
          </div>
        </>
      ) : (
        <p role="status" className="font-whisper text-fore-dim">
          載入中
        </p>
      )}
    </main>
  )
}
