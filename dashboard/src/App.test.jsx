import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.jsx'
import { supabase } from './supabaseClient'
import { ADMIN, TEACHER, profilesTable, renderWithProviders, sessionFor } from './test/render.jsx'

vi.mock('./supabaseClient')

const ADMIN_LABELS = ['Students', 'Enrollment', 'Devices', 'Teachers']
const SHARED_LABELS = ['Sections', 'Live', 'History']

async function navLinks() {
  const nav = await screen.findByRole('navigation', { name: 'Main' })
  return within(nav)
    .getAllByRole('link')
    .map((a) => a.textContent)
}

describe('App navigation', () => {
  describe('as teacher', () => {
    beforeEach(() => {
      supabase.__configure({ session: sessionFor(TEACHER), tables: { profiles: profilesTable(TEACHER) } })
    })

    it('hides admin pages from the nav', async () => {
      renderWithProviders(<App />, { route: '/sections' })
      const links = await navLinks()
      expect(links).toEqual(SHARED_LABELS)
      for (const label of ADMIN_LABELS) expect(links).not.toContain(label)
    })

    it('redirects an admin-only URL to Sections', async () => {
      renderWithProviders(<App />, { route: '/devices' })
      expect(await screen.findByRole('heading', { name: 'Sections' })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Devices' })).not.toBeInTheDocument()
    })
  })

  it('admin sees all pages', async () => {
    supabase.__configure({ session: sessionFor(ADMIN), tables: { profiles: profilesTable(ADMIN) } })
    renderWithProviders(<App />, { route: '/sections' })
    expect(await navLinks()).toEqual([...SHARED_LABELS, ...ADMIN_LABELS])
  })

  it('redirects to login without a session', async () => {
    supabase.__configure({ session: null })
    renderWithProviders(<App />, { route: '/sections' })
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument()
  })
})
