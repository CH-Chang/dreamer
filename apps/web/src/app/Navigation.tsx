import { NavLink, useLocation } from 'react-router-dom'
import { rememberReturnTo } from '../features/auth/return-to'
import { Icon, type IconName } from '../shared/motifs'
import { BakuMark } from '../shared/scene'
import { useCapabilities } from '../stores/connection'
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

const searchTab: Tab = { to: '/search', label: '搜尋', icon: 'search' }

const tabsFor = (isSignedIn: boolean, community: boolean): Tab[] =>
  isSignedIn
    ? [
        { to: '/calendar', label: '日曆', icon: 'calendar' },
        ...(community ? publicTabs : [searchTab]),
        { to: '/me', label: '我的', icon: 'me' },
      ]
    : [...(community ? publicTabs : []), { to: '/', label: '登入', icon: 'login' }]

export function Navigation() {
  const isSignedIn = useSession((state) => state.user !== null)
  const { community } = useCapabilities()
  const { pathname, search } = useLocation()

  return (
    <div className="app-nav">
      <NavLink to={isSignedIn ? '/calendar' : '/'} aria-label="夢貘" className="nav-brand max-md:hidden">
        <BakuMark />
      </NavLink>
      <nav aria-label="主選單" className="nav-tabs">
        {tabsFor(isSignedIn, community).map(({ to, label, icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={to === '/' ? () => rememberReturnTo(pathname + search) : undefined}
            className="nav-tab"
          >
            <Icon name={icon} />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
