import type { User } from '@dreamer/core'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { signOut } from '../../app/sign-out'
import { Astrolabe, Icon, OmenAvatar } from '../../shared/motifs'
import { MessageBox } from '../../shared/ui/MessageBox'
import { DreamButton, DreamLink } from '../../shared/ui/motion'
import { LoadError } from '../../shared/ui/Notice'
import { hasWorkAtRisk } from '../../stores/generations'
import { useCapabilities } from '../../stores/connection'
import { useSession } from '../../stores/session'
import { FilterChips } from '../explore/FilterChips'
import { TileGrid } from '../explore/TileGrid'
import { usePerson } from '../people/use-person'
import { FollowCounts } from '../social/FollowCounts'
import { Quotas } from './Quotas'
import { useMyGallery, visibilityFilters, type DreamCount } from './use-me'
import { useSharePage } from './use-share-page'

const menu = [
  { to: '/settings', label: '設定' },
  { to: '/categories', label: '類別' },
  { to: '/search', label: '搜尋' },
  { to: '/privacy', label: '隱私權聲明' },
  { to: '/terms', label: '服務條款' },
  { to: '/about', label: '關於' },
]

export default function MePage() {
  const user = useSession((state) => state.user)
  const { tiles, filter, setFilter, counts, error, reload } = useMyGallery()
  const { visibility, quotas, admin, social } = useCapabilities()
  if (!user) return null

  return (
    <div className="grid gap-6">
      <Identity user={user} counts={visibility ? counts : counts.slice(0, 1)} />
      {quotas && <Quotas />}
      {visibility && <FilterChips value={filter} options={visibilityFilters} onChange={setFilter} />}
      {error ? <LoadError error={error} onRetry={reload} /> : <TileGrid label="我的夢境" placeKey="me" tiles={tiles} />}
      {tiles?.length === 0 && (
        <div className="grid justify-items-center gap-4 py-8">
          <p className="font-whisper text-fore-dim">這裡還沒有夢</p>
          <DreamLink to="/calendar" variant="ghost">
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
    <header className="grid justify-items-center gap-6 py-3 text-center md:grid-cols-[auto_minmax(0,1fr)] md:items-center md:justify-items-start md:gap-14 md:text-left">
      <Astrolabe className="md:w-[clamp(180px,20vw,268px)] [&>.omen-avatar]:w-[43%]!">
        <OmenAvatar seed={user.handle} src={user.avatar_url} name={user.name} />
      </Astrolabe>
      <div className="grid max-w-full min-w-0 justify-items-center gap-1.5 md:justify-items-start">
        <h1 className="font-serif text-title wrap-anywhere">{user.name}</h1>
        {handles && <p className="text-label text-accent">@{user.handle}</p>}
        {user.bio && <p className="max-w-[28em] text-[0.9375rem] whitespace-pre-wrap wrap-anywhere">{user.bio}</p>}
        <dl className="my-2.5 flex gap-7">
          {counts.map(({ label, value }) => (
            <div key={label} className="flex items-baseline gap-2">
              <dt className="text-label text-fore-dim">{label}</dt>
              <dd className="font-serif text-lg tabular-nums">{value ?? '…'}</dd>
            </div>
          ))}
        </dl>
        {social && <MyFollowCounts handle={user.handle} />}
        <div className="flex flex-wrap justify-center gap-2.5 md:justify-start">
          <DreamLink to="/me/edit" variant="ghost">
            編輯個人檔案
          </DreamLink>
          {sharing && (
            <DreamButton type="button" variant="ghost" onClick={page.share}>
              分享我的頁面
            </DreamButton>
          )}
        </div>
        <p role="status" className="min-h-6 text-label text-fore-dim wrap-anywhere">
          {page.message}
        </p>
      </div>
    </header>
  )
}

const MyFollowCounts = ({ handle }: { handle: string }) => (
  <FollowCounts handle={handle} counts={usePerson(handle).person} />
)

const menuRow =
  'flex min-h-13 w-full items-center justify-between border-b border-line font-whisper text-[0.9375rem] transition-[color,scale] hover:text-accent active:scale-[0.98]'

function Menu({ isAdmin, hasFriends }: { isAdmin: boolean; hasFriends: boolean }) {
  const [confirming, setConfirming] = useState(false)
  const links = [
    ...(hasFriends ? [{ to: '/me/friends', label: '好友' }] : []),
    ...menu,
    ...(isAdmin ? [{ to: '/admin', label: '管理' }] : []),
  ]

  return (
    <nav aria-label="更多" className="mt-6 border-t border-line">
      <ul className="md:grid md:grid-cols-2 md:gap-x-15">
        {links.map(({ to, label }) => (
          <li key={to}>
            <Link to={to} className={menuRow}>
              {label}
              <Icon name="next" />
            </Link>
          </li>
        ))}
        <li>
          <button type="button" className={menuRow} onClick={() => (hasWorkAtRisk() ? setConfirming(true) : signOut())}>
            登出
            <Icon name="next" />
          </button>
        </li>
      </ul>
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
