import { NavLink, useLocation } from 'react-router-dom'
import { rememberReturnTo } from '../features/auth/return-to'
import { BakuMark } from '../shared/engraving'
import { Icon, type IconName } from '../shared/motifs'
import { useCapabilities, type Capabilities } from '../stores/connection'
import { useMessages } from '../stores/messages'
import { useSession } from '../stores/session'

interface Tab {
  to: string
  label: string
  icon: IconName
}

const publicTabs: Tab[] = [
  { to: '/explore', label: '探索', icon: 'explore' },
  { to: '/feed', label: '夢境', icon: 'feed' },
]

const messagesTab: Tab = { to: '/messages', label: '訊息', icon: 'message' }

const searchTab: Tab = { to: '/search', label: '搜尋', icon: 'search' }

const tabsFor = (isSignedIn: boolean, { community, social }: Capabilities): Tab[] =>
  isSignedIn
    ? [
        { to: '/calendar', label: '日曆', icon: 'calendar' },
        ...(community ? publicTabs : [searchTab]),
        ...(social ? [messagesTab] : []),
        { to: '/me', label: '我的', icon: 'me' },
      ]
    : [...(community ? publicTabs : []), { to: '/', label: '登入', icon: 'login' }]

export function Navigation() {
  const isSignedIn = useSession((state) => state.user !== null)
  const capabilities = useCapabilities()
  const unread = useMessages(({ unread }) => unread.open + unread.requests + unread.matches)
  const { pathname, search } = useLocation()

  return (
    <div className="app-nav">
      <NavLink to={isSignedIn ? '/calendar' : '/'} aria-label="夢貘" className="nav-brand max-md:hidden">
        <BakuMark />
      </NavLink>
      <nav aria-label="主選單" className="nav-tabs">
        {tabsFor(isSignedIn, capabilities).map(({ to, label, icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={to === '/' ? () => rememberReturnTo(pathname + search) : undefined}
            className="nav-tab"
          >
            <Icon name={icon} />
            {label}
            {to === messagesTab.to && unread > 0 && (
              <span className="nav-badge">
                {unread > 99 ? '99+' : unread}
                <span className="sr-only"> 個未讀的對話</span>
              </span>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
