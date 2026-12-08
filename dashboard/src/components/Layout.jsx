import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/context.js'
import { navRoutes } from '../lib/nav.js'

export function Layout() {
  const { user, profile, role, signOut } = useAuth()
  return (
    <>
      <header className="topbar">
        <strong>Attendance</strong>
        <nav aria-label="Main">
          {navRoutes(role).map((r) => (
            <NavLink key={r.path} to={r.path}>
              {r.label}
            </NavLink>
          ))}
        </nav>
        <span className="who">
          {profile?.full_name || user?.email} ({role ?? 'no role'})
        </span>
        <button type="button" onClick={signOut}>
          Sign out
        </button>
      </header>
      <main>
        <Outlet />
      </main>
    </>
  )
}
