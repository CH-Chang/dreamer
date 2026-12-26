import type { User } from '@dreamer/core'
import { useState } from 'react'
import { signOut } from '../../app/sign-out'
import { Beast } from '../../shared/engraving'
import { Icon, OmenAvatar, type IconName } from '../../shared/motifs'
import { MessageBox } from '../../shared/ui/MessageBox'
import { DreamButton, DreamLink } from '../../shared/ui/motion'
import { LoadError } from '../../shared/ui/Notice'
import { Row, Rows } from '../../shared/ui/Row'
import { hasWorkAtRisk } from '../../stores/generations'
import { useCapabilities } from '../../stores/connection'
import { useSession } from '../../stores/session'
import { FilterChips } from '../explore/FilterChips'
import { TileGrid } from '../explore/TileGrid'
import { usePerson } from '../people/use-person'
import { FollowCounts } from '../social/FollowCounts'
import { Quotas } from './Quotas'
import './me.css'
import { useMyGallery, visibilityFilters, type DreamCount } from './use-me'
import { useSharePage } from './use-share-page'

const menu: { to: string; label: string; icon: IconName }[] = [
  { to: '/settings', label: '設定', icon: 'settings' },
  { to: '/categories', label: '類別', icon: 'folder' },
  { to: '/search', label: '搜尋', icon: 'search' },
  { to: '/privacy', label: '隱私權聲明', icon: 'shield' },
  { to: '/terms', label: '服務條款', icon: 'text' },
  { to: '/about', label: '關於', icon: 'night' },
]

export default function MePage() {
  const user = useSession((state) => state.user)
  const { tiles, filter, setFilter, counts, error, reload } = useMyGallery()
  const { visibility, quotas, admin, social } = useCapabilities()
  if (!user) return null

  return (
    <div className="page">
      <Identity user={user} counts={visibility ? counts : counts.slice(0, 1)} />
      {quotas && <Quotas />}
      {visibility && <FilterChips value={filter} options={visibilityFilters} onChange={setFilter} />}
      {error ? <LoadError error={error} onRetry={reload} /> : <TileGrid label="我的夢境" placeKey="me" tiles={tiles} />}
      {tiles?.length === 0 && (
        <div className="grid justify-items-center gap-4 py-8">
          <p className="text-fore-dim">這裡還沒有夢</p>
          <DreamLink to="/calendar">
            記下一個夢
          </DreamLink>
        </div>
      )}
      <Menu isAdmin={admin && user.role === 'admin'} hasFriends={social} />
    </div>
  )
}

function Identity({ user, counts }: { user: User; counts: DreamCount[] }) {
  const page = useSharePage(user.handle)
  const { handles, sharing, social } = useCapabilities()

  return (
    <header className="me-head">
      <Beast dreams={counts[0].value ?? 0} />
      <div className="grid min-w-0 gap-2">
        <OmenAvatar seed={user.handle} src={user.avatar_url} name={user.name} size={56} />
        <h1 className="text-title wrap-anywhere">{user.name}</h1>
        {handles && <p className="text-small text-accent">@{user.handle}</p>}
        {user.bio && <p className="max-w-[28em] whitespace-pre-wrap wrap-anywhere">{user.bio}</p>}
        <dl className="flex gap-6">
          {counts.map(({ label, value }) => (
            <div key={label} className="flex items-baseline gap-2">
              <dt className="text-small text-fore-dim">{label}</dt>
              <dd className="text-head tabular-nums">{value ?? '…'}</dd>
            </div>
          ))}
        </dl>
        {social && <MyFollowCounts handle={user.handle} />}
        <div className="-ml-2.5 flex flex-wrap gap-1">
          <DreamLink to="/me/edit" variant="quiet" icon={<Icon name="edit" />}>
            編輯個人檔案
          </DreamLink>
          {sharing && (
            <DreamButton type="button" variant="quiet" icon={<Icon name="share" />} onClick={page.share}>
              分享我的頁面
            </DreamButton>
          )}
        </div>
        <p role="status" className="text-small text-fore-dim wrap-anywhere">
          {page.message}
        </p>
      </div>
    </header>
  )
}

const MyFollowCounts = ({ handle }: { handle: string }) => (
  <FollowCounts handle={handle} counts={usePerson(handle).person} />
)

function Menu({ isAdmin, hasFriends }: { isAdmin: boolean; hasFriends: boolean }) {
  const [confirming, setConfirming] = useState(false)
  const links = [
    ...(hasFriends ? [{ to: '/me/friends', label: '好友', icon: 'friends' as const }] : []),
    ...menu,
    ...(isAdmin ? [{ to: '/admin', label: '管理', icon: 'key' as const }] : []),
  ]

  return (
    <nav aria-label="更多">
      <Rows>
        {links.map((link) => (
          <Row key={link.to} {...link} />
        ))}
        <Row icon="open" label="登出" onClick={() => (hasWorkAtRisk() ? setConfirming(true) : signOut())} />
      </Rows>
      <MessageBox
        open={confirming}
        title="作品還沒完成"
        message="現在登出會失去正在製作的作品。"
        confirmText="仍要登出"
        onConfirm={signOut}
        onCancel={() => setConfirming(false)}
      />
    </nav>
  )
}
