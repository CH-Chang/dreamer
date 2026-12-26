import { MotionConfig } from 'framer-motion'
import { lazy, Suspense, useEffect, useLayoutEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { RequireAuth } from '../features/auth/RequireAuth'
import { SessionGate } from '../features/auth/SessionGate'
import { VisitorOnly } from '../features/auth/VisitorOnly'
import { isFollowList } from '../features/social/follow-lists'
import { NativeApp } from '../platform/native'
import { DreamScene, sceneBus, type SceneMood } from '../shared/scene'
import { PageTransition } from '../shared/ui/motion'
import { useAiGuide } from '../stores/ai-guide'
import { useCapabilities, useConnection } from '../stores/connection'
import { useSession } from '../stores/session'
import { useStoragePlace } from '../stores/storage-place'
import { setCinema } from '../stores/theme'
import { Decor } from './Decor'
import { ErrorBoundary } from './ErrorBoundary'
import { MainLayout } from './MainLayout'
import { PageLoading } from './PageLoading'
import { startRealtime } from './realtime'
import { SessionNotice } from './SessionNotice'

const LandingPage = lazy(() => import('../features/landing/LandingPage'))
const FeedPage = lazy(() => import('../features/feed/FeedPage'))
const ExplorePage = lazy(() => import('../features/explore/ExplorePage'))
const PersonPage = lazy(() => import('../features/people/PersonPage'))
const PeoplePage = lazy(() => import('../features/social/PeoplePage'))
const FriendsPage = lazy(() => import('../features/social/FriendsPage'))
const AboutPage = lazy(() => import('../features/about/AboutPage'))
const PrivacyPage = lazy(() => import('../features/legal/PrivacyPage'))
const TermsPage = lazy(() => import('../features/legal/TermsPage'))
const SettingsPage = lazy(() => import('../features/settings/SettingsPage'))
const DreamPage = lazy(() => import('../features/dreams/DreamPage'))
const CalendarPage = lazy(() => import('../features/calendar/CalendarPage'))
const CategoriesPage = lazy(() => import('../features/categories/CategoriesPage'))
const SearchPage = lazy(() => import('../features/search/SearchPage'))
const MePage = lazy(() => import('../features/me/MePage'))
const MessagesPage = lazy(() => import('../features/messages/MessagesPage'))
const MatchingPage = lazy(() => import('../features/matching/MatchingPage'))
const AdminPage = lazy(() => import('../features/admin/AdminPage'))
const EditProfilePage = lazy(() => import('../features/me/EditProfilePage'))
const DriveNotice = lazy(() => import('../features/connection/DriveNotice'))
const StoragePlaceStep = lazy(() => import('../features/storage-place/StoragePlaceStep'))
const VideoNews = lazy(() => import('../features/artworks/VideoNews'))
const AiGuideDialog = lazy(() => import('../features/ai-access/AiGuideDialog'))

function moodFor(pathname: string): SceneMood {
  if (pathname === '/') return 'landing'
  if (pathname.startsWith('/dream/')) return 'dream'
  if (pathname === '/calendar') return 'calendar'
  if (pathname === '/explore' || pathname.startsWith('/@')) return 'explore'
  return pathname === '/feed' ? 'feed' : 'quiet'
}

function DreamRoute() {
  const { id = '' } = useParams()
  return <DreamPage key={id} id={id} />
}

// To everyone else this is an unknown page.
function AdminRoute() {
  const isAdmin = useSession((state) => state.user?.role === 'admin')
  return isAdmin ? <AdminPage /> : <Navigate to="/" replace />
}

// The router has no pattern for "@" followed by a name, so any single segment arrives here.
function PersonRoute() {
  const { address = '' } = useParams()
  return address.startsWith('@') ? <PersonPage key={address} handle={address.slice(1)} /> : <Navigate to="/" replace />
}

function PeopleRoute() {
  const { address = '', list = '' } = useParams()
  return address.startsWith('@') && isFollowList(list) ? (
    <PeoplePage key={address + list} handle={address.slice(1)} list={list} />
  ) : (
    <Navigate to="/" replace />
  )
}

export function App() {
  const { pathname } = useLocation()
  const { community, social, admin } = useCapabilities()
  const mode = useConnection((state) => state.mode)
  const userId = useSession((state) => state.user?.id)
  const isAiStepDone = useConnection(({ mode, aiOffered }) => mode !== 'drive' || aiOffered)
  const hasDrive = useStoragePlace((state) => state.isGranted)
  const isGuideOpen = useAiGuide((state) => state.isOpen)

  useLayoutEffect(() => setCinema(pathname === '/feed'), [pathname])
  useEffect(() => sceneBus.setMood(moodFor(pathname)), [pathname])
  useEffect(() => (userId && social ? startRealtime() : undefined), [userId, social])

  return (
    <MotionConfig reducedMotion="user">
      <DreamScene />
      <Decor />
      <ErrorBoundary resetKey={pathname}>
        <SessionGate>
          <Routes>
            <Route element={<VisitorOnly />}>
              <Route
                path="/"
                element={
                  <PageTransition>
                    <Suspense fallback={<PageLoading />}>
                      <LandingPage />
                    </Suspense>
                  </PageTransition>
                }
              />
            </Route>
            <Route element={<MainLayout />}>
              {community && (
                <>
                  <Route path="/explore" element={<ExplorePage />} />
                  <Route path="/feed" element={<FeedPage />} />
                  <Route path="/:address" element={<PersonRoute />} />
                  <Route path="/:address/:list" element={<PeopleRoute />} />
                </>
              )}
              <Route path="/about" element={<AboutPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/dream/:id" element={<DreamRoute />} />
              {admin && <Route path="/admin" element={<AdminRoute />} />}
              <Route element={<RequireAuth />}>
                <Route path="/calendar" element={<CalendarPage />} />
                <Route path="/categories" element={<CategoriesPage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/me" element={<MePage />} />
                {social && <Route path="/messages/:handle?" element={<MessagesPage />} />}
                {social && <Route path="/messages/dream-friends/:code?" element={<MatchingPage />} />}
                <Route path="/me/edit" element={<EditProfilePage />} />
                {community && <Route path="/me/friends" element={<FriendsPage />} />}
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </SessionGate>
      </ErrorBoundary>
      <SessionNotice />
      {userId && (
        <Suspense>
          <VideoNews key={userId} />
        </Suspense>
      )}
      {isGuideOpen && (
        <Suspense>
          <AiGuideDialog />
        </Suspense>
      )}
      {userId && hasDrive && isAiStepDone && (
        <Suspense>
          <StoragePlaceStep key={userId} />
        </Suspense>
      )}
      {mode === 'drive' && (
        <Suspense>
          <DriveNotice />
        </Suspense>
      )}
      {NativeApp && (
        <Suspense>
          <NativeApp />
        </Suspense>
      )}
    </MotionConfig>
  )
}
