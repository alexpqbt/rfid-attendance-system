export const ROUTES = [
  { path: '/sections', label: 'Sections', adminOnly: false },
  { path: '/live', label: 'Live', adminOnly: false },
  { path: '/history', label: 'History', adminOnly: false },
  { path: '/students', label: 'Students', adminOnly: true },
  { path: '/enrollment', label: 'Enrollment', adminOnly: true },
  { path: '/devices', label: 'Devices', adminOnly: true },
  { path: '/teachers', label: 'Teachers', adminOnly: true },
]

/** Nav entries visible to a role ('admin' | 'teacher' | null). */
export function navRoutes(role) {
  return ROUTES.filter((r) => !r.adminOnly || role === 'admin')
}

/** Whether a role may open a path (matched by top-level route prefix). */
export function canAccess(role, path) {
  const route = ROUTES.find((r) => path === r.path || path.startsWith(`${r.path}/`))
  if (!route) return false
  return !route.adminOnly || role === 'admin'
}
