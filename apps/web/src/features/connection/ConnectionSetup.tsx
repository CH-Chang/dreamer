import { useState } from 'react'
import { Plate } from '../../shared/engraving'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { Phrases } from '../../shared/ui/Phrases'
import { useAction } from '../../shared/use-action'
import { useConnection, type ConnectionMode } from '../../stores/connection'
import { findServer } from './server-address'
import './connection.css'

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
    <main className="connection">
      <Plate picture={{ kind: 'sky' }} />
      <header className="grid gap-2">
        <h1 className="text-title whitespace-nowrap">夢要收在哪裡</h1>
        <p className="text-small text-fore-dim">之後可以在設定裡更換。</p>
      </header>
      <form
        className="grid content-start gap-[inherit]"
        onSubmit={(event) => {
          event.preventDefault()
          if (mode === 'server') void run()
          else connectDrive()
        }}
      >
        <fieldset disabled={busy} className="min-w-0">
          <legend className="sr-only">連線方式</legend>
          <div className="connection-choices">
            {modes.map(({ value, name, hint }) => (
              <label key={value} className="connection-choice">
                <input
                  type="radio"
                  name="connection"
                  checked={mode === value}
                  onChange={() => setMode(value)}
                  aria-describedby={`connection-${value}`}
                  className="tick"
                />
                <span>{name}</span>
                <span id={`connection-${value}`} className="connection-hint">
                  <Phrases>{hint}</Phrases>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <div className="connection-next">
            {mode === 'server' && (
              <div className="connection-address">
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
                  aria-invalid={error != null}
                  readOnly={busy}
                  inputMode="url"
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="dreamer.example.com"
                  className="field"
                />
              </div>
            )}
            <DreamButton loading={busy}>{mode === 'server' ? '測試並繼續' : '繼續'}</DreamButton>
          </div>
          {mode === 'server' && <ErrorText>{error}</ErrorText>}
        </div>
      </form>
    </main>
  )
}
