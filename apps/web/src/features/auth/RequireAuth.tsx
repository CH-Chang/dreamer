import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useSession } from '../../stores/session'
import { rememberReturnTo } from './return-to'

function RedirectToLogin({ remember }: { remember: boolean }) {
  const { pathname, search, hash } = useLocation()
  const [destination] = useState(pathname + search + hash)

  useEffect(() => {
    if (remember) rememberReturnTo(destination)
  }, [remember, destination])

  return <Navigate to="/" replace />
}

export function RequireAuth() {
  const isSignedIn = useSession((state) => state.user !== null)
  const expired = useSession((state) => state.expired)
  const [startedSignedIn] = useState(isSignedIn)

  if (isSignedIn) return <Outlet />
  return <RedirectToLogin remember={expired || !startedSignedIn} />
}
