import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { supabase } from '../supabaseClient'
import { renderWithProviders } from '../test/render.jsx'
import Login from './Login.jsx'

vi.mock('../supabaseClient')

describe('Login', () => {
  beforeEach(() => {
    supabase.__configure({ session: null })
  })

  it('shows the sign-in error', async () => {
    supabase.auth.signInWithPassword.mockResolvedValueOnce({
      data: { session: null, user: null },
      error: { message: 'Invalid login credentials' },
    })
    const user = userEvent.setup()
    renderWithProviders(<Login />, { route: '/login' })

    await user.type(screen.getByLabelText('Email'), 'teacher@local.test')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid login credentials')
    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'teacher@local.test', password: 'wrong' })
  })

  it('shows no error before submitting', () => {
    renderWithProviders(<Login />, { route: '/login' })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
