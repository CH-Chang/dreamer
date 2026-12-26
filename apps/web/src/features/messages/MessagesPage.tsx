import type { MessageBox } from '@dreamer/core'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Conversation } from './Conversation'
import { ConversationList } from './ConversationList'
import './messages.css'
import { useVisibleHeight } from './use-visible-height'

const messagesAddress = (box: MessageBox, handle?: string) =>
  `/messages${handle ? `/${encodeURIComponent(handle)}` : ''}${box === 'requests' ? '?box=requests' : ''}`

export default function MessagesPage() {
  const { handle } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const box = params.get('box') === 'requests' ? 'requests' : 'open'
  useVisibleHeight()

  return (
    <div className="mail" data-open={handle ? '' : undefined}>
      <ConversationList
        box={box}
        active={handle}
        addressOf={(person) => messagesAddress(box, person)}
        onBox={(next) => navigate(messagesAddress(next, handle), { replace: true })}
      />
      {handle ? (
        <Conversation
          key={handle}
          handle={handle}
          listAddress={messagesAddress(box)}
          onLeave={() => navigate(messagesAddress(box), { replace: true })}
        />
      ) : (
        <p className="mail-none">選一個對話</p>
      )}
    </div>
  )
}
