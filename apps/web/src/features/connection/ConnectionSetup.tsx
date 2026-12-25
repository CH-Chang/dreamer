import { useState } from 'react'
import { BakuMark } from '../../shared/scene'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { useConnection, type ConnectionMode } from '../../stores/connection'
import { findServer } from './server-address'

const modes: { value: ConnectionMode; name: string; hint: string }[] = [
  { value: 'server', name: '連線到伺服器', hint: '在多個裝置同步，也能看別人的夢、留言和分享。' },
  { value: 'drive', name: 'Google Drive', hint: '不需要伺服器。夢存在你自己的試算表，只有你看得到。' },
]

export default function ConnectionSetup() {
  const { serverUrl, connectServer, connectDrive } = useConnection()
  const [mode, setMode] = useState<ConnectionMode>('server')
  const [address, setAddress] = useState(serverUrl)
  const { run, busy, error, clearError } = useAction(async () => connectServer(await findServer(address)))

  return (
    <main className="safe-x mx-auto grid min-h-dvh max-w-md content-center gap-8 py-8">
      <header className="grid gap-3">
        <BakuMark className="w-16 text-accent" />
        <h1 className="font-serif text-title">夢要收在哪裡</h1>
        <p className="text-sm text-fore-dim">之後可以在設定裡更換。</p>
      </header>
      <form
        className="grid gap-6"
        onSubmit={(event) => {
          event.preventDefault()
          if (mode === 'server') void run()
          else connectDrive()
        }}
      >
        <fieldset disabled={busy} className="min-w-0 border-t border-line">
          <legend className="sr-only">連線方式</legend>
          {modes.map(({ value, name, hint }) => (
            <label key={value} className="flex min-h-11 cursor-pointer gap-3 border-b border-line py-4">
              <input
                type="radio"
                name="connection"
                checked={mode === value}
                onChange={() => setMode(value)}
                aria-describedby={`connection-${value}`}
                className="mt-0.5 h-5 w-5 shrink-0 accent-accent"
              />
              <span className="grid gap-1">
                <span>{name}</span>
                <span id={`connection-${value}`} className="text-sm text-fore-dim">
                  {hint}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
        {mode === 'server' && (
          <div>
            <label htmlFor="server-address" className="field-label">
              伺服器網址
            </label>
            <input
              id="server-address"
              value={address}
              onChange={(event) => {
                setAddress(event.target.value)
                clearError()
              }}
              required
              readOnly={busy}
              inputMode="url"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              placeholder="dreamer.example.com"
              className="field"
            />
            <ErrorText>{error}</ErrorText>
          </div>
        )}
        <DreamButton loading={busy}>{mode === 'server' ? '測試並繼續' : '繼續'}</DreamButton>
      </form>
    </main>
  )
}
