import { useNavigate, useParams } from 'react-router-dom'
import { LoadError } from '../../shared/ui/Notice'
import { matchesAddress } from '../messages/addresses'
import { MailTabs } from '../messages/MailTabs'
import '../messages/messages.css'
import { useVisibleHeight } from '../messages/use-visible-height'
import { MatchConversation } from './MatchConversation'
import { MatchDayView } from './MatchDayView'
import './matching.css'
import { MatchIntro } from './MatchIntro'
import { MatchList } from './MatchList'
import { MatchProfileButtons } from './MatchSettings'
import { useMatchProfile } from './use-matching'

export default function MatchingPage() {
  const { code } = useParams()
  const navigate = useNavigate()
  const { data: profile, error, reload } = useMatchProfile()
  useVisibleHeight()

  return (
    <div className="mail" data-open={code ? '' : undefined} data-day={code ? undefined : ''}>
      <div className="mail-list">
        <MailTabs active="matches" />
        <MatchList active={code} />
      </div>
      {code ? (
        <MatchConversation key={code} code={code} onLeave={() => navigate(matchesAddress(), { replace: true })} />
      ) : (
        <div className="match-day">
          {profile === undefined && error != null && <LoadError error={error} onRetry={reload} />}
          {profile === null && <MatchIntro />}
          {profile && (
            <>
              <MatchDayView onChat={(chosen) => navigate(matchesAddress(chosen))} />
              <MatchProfileButtons profile={profile} />
            </>
          )}
        </div>
      )}
    </div>
  )
}
