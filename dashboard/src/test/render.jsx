import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthProvider } from '../auth/AuthProvider.jsx'

export const TEACHER = { id: '22222222-2222-4222-8222-222222222222', full_name: 'Local Teacher', role: 'teacher' }
export const ADMIN = { id: '11111111-1111-4111-8111-111111111111', full_name: 'Local Admin', role: 'admin' }

export function sessionFor(profile) {
  return { access_token: 't', user: { id: profile.id, email: `${profile.role}@local.test` } }
}

/** profiles table handler: single-row lookup returns the given profile, list returns [profile]. */
export function profilesTable(profile) {
  return (q) => ({ data: q.single ? profile : [profile], error: null })
}

export function renderWithProviders(ui, { route = '/' } = {}) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>{ui}</AuthProvider>
    </MemoryRouter>,
  )
}
