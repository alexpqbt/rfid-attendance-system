import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './context.js'

/** Route guard: requires a session; with adminOnly, also role 'admin'. */
export function RequireAuth({ adminOnly = false, children }) {
  const { session, role, loading } = useAuth()
  const location = useLocation()

  if (loading) return <p className="muted">Loading…</p>
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (adminOnly && role !== 'admin') return <Navigate to="/sections" replace />
  return children ?? <Outlet />
}
