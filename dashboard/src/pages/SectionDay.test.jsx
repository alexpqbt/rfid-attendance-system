import { act, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { supabase } from '../supabaseClient'
import SectionDay from './SectionDay.jsx'

vi.mock('../supabaseClient')

const SECTION = '33333333-3333-4333-8333-333333333333'
const ANA = { id: 'a', student_no: '2026-0001', full_name: 'Ana Santos' }
const BEN = { id: 'b', student_no: '2026-0002', full_name: 'Ben Cruz' }

// 2026-12-08 12:00 Asia/Manila
const NOW = new Date('2026-12-08T04:00:00Z')

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[`/sections/${SECTION}`]}>
      <Routes>
        <Route path="/sections/:id" element={<SectionDay />} />
      </Routes>
    </MemoryRouter>,
  )
}

function cells(student) {
  return within(screen.getByTestId(`roster-${student.id}`))
    .getAllByRole('cell')
    .map((c) => c.textContent)
}

function insert(row) {
  act(() => {
    supabase.__emit({ eventType: 'INSERT', schema: 'public', table: 'attendance_events', new: row })
  })
}

describe('SectionDay', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    supabase.__configure({
      tables: {
        sections: { data: { id: SECTION, code: 'CS101-A', name: 'Intro to Computing', term: '' }, error: null },
        enrollments: { data: [{ student: BEN }, { student: ANA }], error: null },
        attendance_events: {
          data: [{ id: 1, student_id: ANA.id, status: 'ok', direction: 'in', created_at: '2026-12-08T00:30:00Z' }],
          error: null,
        },
      },
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders the roster with time-in, duration and absent', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: 'CS101-A — Intro to Computing' })).toBeInTheDocument()
    await screen.findByText('08:30')

    expect(cells(ANA)).toEqual(['2026-0001', 'Ana Santos', '08:30', '', '0h 00m', 'In'])
    expect(cells(BEN)).toEqual(['2026-0002', 'Ben Cruz', '', '', '', 'Absent'])
    expect(screen.getByText('Present 1 / 2')).toBeInTheDocument()

    // day query uses Manila day bounds
    const q = supabase.__queries.find((x) => x.table === 'attendance_events')
    expect(q.ops).toContainEqual(['gte', 'created_at', '2026-12-07T16:00:00.000Z'])
    expect(q.ops).toContainEqual(['lt', 'created_at', '2026-12-08T16:00:00.000Z'])
    expect(q.ops).toContainEqual(['eq', 'section_id', SECTION])
  })

  it('applies Realtime INSERTs for this section', async () => {
    renderPage()
    await screen.findByText('08:30')

    const ch = supabase.__channels[0]
    expect(ch.handlers[0].filter).toMatchObject({ event: 'INSERT', table: 'attendance_events', filter: `section_id=eq.${SECTION}` })

    insert({ id: 2, section_id: SECTION, student_id: BEN.id, status: 'ok', direction: 'in', created_at: '2026-12-08T01:00:00Z' })
    expect(cells(BEN)).toEqual(['2026-0002', 'Ben Cruz', '09:00', '', '0h 00m', 'In'])

    insert({ id: 3, section_id: SECTION, student_id: ANA.id, status: 'ok', direction: 'out', created_at: '2026-12-08T02:15:00Z' })
    expect(cells(ANA)).toEqual(['2026-0001', 'Ana Santos', '08:30', '10:15', '1h 45m', 'Out'])

    // other sections and non-ok taps do not change the roster
    insert({ id: 4, section_id: 'other', student_id: ANA.id, status: 'ok', direction: 'in', created_at: '2026-12-08T03:00:00Z' })
    insert({ id: 5, section_id: SECTION, student_id: ANA.id, status: 'not_enrolled', direction: null, created_at: '2026-12-08T03:00:00Z' })
    expect(cells(ANA)).toEqual(['2026-0001', 'Ana Santos', '08:30', '10:15', '1h 45m', 'Out'])
    expect(screen.getByText('Present 2 / 2')).toBeInTheDocument()
  })

  it('removes the Realtime channel on unmount', async () => {
    const { unmount } = renderPage()
    await screen.findByText('08:30')
    const ch = supabase.__channels[0]
    unmount()
    expect(supabase.removeChannel).toHaveBeenCalledWith(ch)
  })
})
