import { useEffect, useState } from 'react'
import { ErrorText } from '../components/ErrorText.jsx'
import { formatDateTime } from '../lib/time.js'
import { supabase } from '../supabaseClient'

const LIMIT = 100
const COLUMNS = 'id,created_at,status,direction,card_uid,section_id,section:sections(code),student:students(student_no,full_name)'

const ROW_CLASS = { not_enrolled: 'row-warn', unknown_card: 'row-error' }

function describe(e) {
  if (e.status === 'ok') return e.direction === 'in' ? 'IN' : 'OUT'
  if (e.status === 'not_enrolled') return 'Not enrolled'
  if (e.status === 'unknown_card') return 'Unknown card'
  return e.status
}

export default function Live() {
  const [events, setEvents] = useState([])
  const [error, setError] = useState(null)
  const [live, setLive] = useState(false)

  useEffect(() => {
    let active = true

    supabase
      .from('attendance_events')
      .select(COLUMNS)
      .order('created_at', { ascending: false })
      .limit(LIMIT)
      .then(({ data, error }) => {
        if (!active) return
        setError(error)
        setEvents((prev) => {
          const ids = new Set(prev.map((e) => e.id))
          return [...prev, ...(data ?? []).filter((e) => !ids.has(e.id))].slice(0, LIMIT)
        })
      })

    const channel = supabase
      .channel('live-feed')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'attendance_events' }, async (payload) => {
        // payload has no joined rows; fetch them (RLS applies)
        const { data } = await supabase.from('attendance_events').select(COLUMNS).eq('id', payload.new.id).maybeSingle()
        if (!active) return
        const row = data ?? payload.new
        setEvents((prev) => [row, ...prev.filter((e) => e.id !== row.id)].slice(0, LIMIT))
      })
      .subscribe((status) => setLive(status === 'SUBSCRIBED'))

    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [])

  return (
    <section>
      <h1>
        Live taps <span className={live ? 'badge ok' : 'badge'}>{live ? 'live' : 'offline'}</span>
      </h1>
      <ErrorText error={error} />
      <table>
        <thead>
          <tr>
            <th>Time</th>
            <th>Section</th>
            <th>Student</th>
            <th>Card UID</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          {events.map((e) => (
            <tr key={e.id} className={ROW_CLASS[e.status]}>
              <td>{formatDateTime(e.created_at)}</td>
              <td>{e.section?.code ?? e.section_id}</td>
              <td>{e.student ? `${e.student.full_name} (${e.student.student_no})` : ''}</td>
              <td className="mono">{e.card_uid}</td>
              <td>{describe(e)}</td>
            </tr>
          ))}
          {events.length === 0 && (
            <tr>
              <td colSpan={5} className="muted">
                No taps yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  )
}
