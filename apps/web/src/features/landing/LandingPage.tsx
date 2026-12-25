import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { sceneBus } from '../../shared/scene'
import { DreamLink } from '../../shared/ui/motion'
import { useCapabilities } from '../../stores/connection'
import { useSession } from '../../stores/session'
import { SignInPanel } from '../auth/SignInPanel'
import './landing.css'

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
      <h1 aria-label="夢貘" className="landing-title" data-scene-title>
        <span>夢</span>
        <span>貘</span>
      </h1>
      <p className="landing-vow" data-calm="0.08">
        <span>把夢交給我，</span>
        <span>醒來還找得到</span>
      </p>
      <div ref={actsRef} className="landing-acts">
        <SignInPanel />
        {community && (
          <DreamLink to="/explore" variant="ghost">
            探索
          </DreamLink>
        )}
      </div>
      <nav aria-label="說明" className="landing-fine">
        <Link to="/privacy">隱私權聲明</Link>
        <Link to="/terms">服務條款</Link>
      </nav>
    </main>
  )
}
