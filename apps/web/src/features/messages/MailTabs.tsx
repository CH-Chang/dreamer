import { useNavigate } from 'react-router-dom'
import { useMessages } from '../../stores/messages'
import { tabAddress, type MailTab } from './addresses'
import { Unread } from './MailRow'

const tabs: { value: MailTab; label: string; unit: string }[] = [
  { value: 'open', label: '訊息', unit: '個未讀的對話' },
  { value: 'requests', label: '訊息請求', unit: '個未讀的對話' },
  { value: 'matches', label: '夢友', unit: '個新消息' },
]

export function MailTabs({ active, handle }: { active: MailTab; handle?: string }) {
  const unread = useMessages((state) => state.unread)
  const navigate = useNavigate()

  return (
    <>
      <h1 className="font-serif text-heading">訊息</h1>
      <div role="group" aria-label="對話種類" className="flex flex-wrap gap-2">
        {tabs.map(({ value, label, unit }) => (
          <button
            key={value}
            type="button"
            aria-pressed={active === value}
            onClick={() => active !== value && navigate(tabAddress(value, handle), { replace: true })}
            className="chip"
          >
            {label}
            {unread[value] > 0 && <Unread count={unread[value]} unit={unit} />}
          </button>
        ))}
      </div>
    </>
  )
}
