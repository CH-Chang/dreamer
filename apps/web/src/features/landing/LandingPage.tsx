import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { isNative } from '../../platform/native'
import { androidAppUrl } from '../../shared/android-app'
import { Plate, sceneBus } from '../../shared/engraving'
import { DreamLink } from '../../shared/ui/motion'
import { useCapabilities } from '../../stores/connection'
import { useSession } from '../../stores/session'
import { SignInPanel } from '../auth/SignInPanel'
import './landing.css'

const BEAST_DREAMS = 90

export default function LandingPage() {
  const actsRef = useRef<HTMLDivElement>(null)
  const { community } = useCapabilities()

  useEffect(
    () =>
      useSession.subscribe(({ user }, previous) => {
        if (!user || previous.user) return
        const { left, top, width, height } = actsRef.current!.getBoundingClientRect()
        void sceneBus.dive(left + width / 2, top + height / 2)
      }),
    [],
  )

  return (
    <main className="landing">
      <Plate picture={{ kind: 'sky', dreams: BEAST_DREAMS }} />
      <h1 className="landing-title">夢貘</h1>
      <p className="landing-vow">
        把夢交給我，
        <br />
        醒來還找得到
      </p>
      <div ref={actsRef} className="landing-acts">
        <SignInPanel />
        {community && (
          <DreamLink to="/explore" variant="quiet">
            探索
          </DreamLink>
        )}
      </div>
      <nav aria-label="說明" className="landing-fine">
        <Link to="/privacy">隱私權聲明</Link>
        <Link to="/terms">服務條款</Link>
        {!isNative && (
          <a href={androidAppUrl} target="_blank" rel="noopener noreferrer">
            下載 Android App
          </a>
        )}
      </nav>
    </main>
  )
}
