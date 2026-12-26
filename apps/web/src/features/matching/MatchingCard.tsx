import { Link } from 'react-router-dom'
import { Icon } from '../../shared/motifs'
import { matchesAddress } from '../messages/addresses'
import { Constellation } from './Constellation'
import './matching.css'
import { useMatchProfile } from './use-matching'

export function MatchingCard() {
  const { data: profile } = useMatchProfile()
  if (profile !== null) return null

  return (
    <Link to={matchesAddress()} className="matching-card">
      <Constellation seed="夢友" stage={2} />
      <span>
        <strong>夢友</strong>
        <span>從相像的夢，慢慢認識一個人</span>
      </span>
      <Icon name="next" />
    </Link>
  )
}
