import { useEffect, useState } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { useSession } from '../../stores/session'
import { clearReturnTo, readReturnTo } from './return-to'

function EnterApp() {
  const [destination] = useState(() => readReturnTo() ?? '/calendar')
  useEffect(() => void clearReturnTo(), [])
  return <Navigate to={destination} replace />
}

export function VisitorOnly() {
  const isSignedIn = useSession((state) => state.user !== null)
  return isSignedIn ? <EnterApp /> : <Outlet />
}
