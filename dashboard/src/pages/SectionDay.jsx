import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorText } from '../components/ErrorText.jsx'
import { summarizeDay } from '../lib/attendance.js'
import { downloadCsv, toCsv } from '../lib/csv.js'
import { dayBounds, formatDuration, formatTime, today } from '../lib/time.js'
import { supabase } from '../supabaseClient'

function mergeById(a, b) {
  const map = new Map(a.map((e) => [e.id, e]))
  for (const e of b) map.set(e.id, e)
  return [...map.values()]
}

const STATUS_LABEL = { absent: 'Absent', in: 'In', out: 'Out' }

function SectionDayView({ id }) {
  const [date, setDate] = useState(() => today())
  const [section, setSection] = useState(null)
  const [roster, setRoster] = useState([])
  const [events, setEvents] = useState([])
  const [error, setError] = useState(null)
  const [live, setLive] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([
      supabase.from('sections').select('id,code,name,term').eq('id', id).maybeSingle(),
      supabase.from('enrollments').select('student:students(id,student_no,full_name)').eq('section_id', id),
    ]).then(([s, r]) => {
      if (!active) return
      setError(s.error || r.error)
      setSection(s.data ?? null)
      setRoster((r.data ?? []).map((x) => x.student).filter(Boolean))
    })
    return () => {
      active = false
    }
  }, [id])

  useEffect(() => {
    if (!date) return
    let active = true
    const { start, end } = dayBounds(date)
    supabase
      .from('attendance_events')
      .select('id,student_id,status,direction,created_at')
      .eq('section_id', id)
      .eq('status', 'ok')
      .gte('created_at', start)
      .lt('created_at', end)
      .order('created_at')
      .then(({ data, error }) => {
        if (!active) return
        if (error) setError(error)
        // keep Realtime rows that arrived while loading
        else setEvents((prev) => mergeById(prev, data ?? []))
      })
    return () => {
      active = false
    }
  }, [id, date])

  useEffect(() => {
    const channel = supabase
      .channel(`section-day-${id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'attendance_events', filter: `section_id=eq.${id}` },
        (payload) => {
          const row = payload.new
          if (row?.status === 'ok') setEvents((prev) => mergeById(prev, [row]))
        },
      )
      .subscribe((status) => setLive(status === 'SUBSCRIBED'))
    return () => {
      supabase.removeChannel(channel)
    }
  }, [id])

  // summarizeDay keeps only events on the selected local date
  const summary = useMemo(() => summarizeDay(roster, events, date), [roster, events, date])
  const present = summary.filter((r) => !r.absent).length

  function exportCsv() {
    const rows = [
      ['Section', 'Date', 'Student No', 'Name', 'Time in', 'Time out', 'Minutes', 'Status'],
      ...summary.map((r) => [
        section?.code ?? id,
        date,
        r.student.student_no,
        r.student.full_name,
        formatTime(r.timeIn),
        formatTime(r.timeOut),
        r.minutes ?? '',
        STATUS_LABEL[r.status],
      ]),
    ]
    downloadCsv(`${section?.code ?? id}_${date}.csv`, toCsv(rows))
  }

  return (
    <section>
      <p>
        <Link to="/sections">← Sections</Link>
      </p>
      <h1>{section ? `${section.code} — ${section.name}` : 'Section'}</h1>
      <div className="toolbar">
        <label>
          Date <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <button type="button" onClick={exportCsv} disabled={summary.length === 0}>
          Export CSV
        </button>
        <span className={live ? 'badge ok' : 'badge'}>{live ? 'live' : 'offline'}</span>
        <span className="muted">
          Present {present} / {summary.length}
        </span>
      </div>
      <ErrorText error={error} />
      <table>
        <thead>
          <tr>
            <th>Student No</th>
            <th>Name</th>
            <th>Time in</th>
            <th>Time out</th>
            <th>Duration</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {summary.map((r) => (
            <tr key={r.student.id} className={r.absent ? 'row-absent' : undefined} data-testid={`roster-${r.student.id}`}>
              <td>{r.student.student_no}</td>
              <td>{r.student.full_name}</td>
              <td>{formatTime(r.timeIn)}</td>
              <td>{formatTime(r.timeOut)}</td>
              <td>{r.absent ? '' : formatDuration(r.minutes)}</td>
              <td>{STATUS_LABEL[r.status]}</td>
            </tr>
          ))}
          {summary.length === 0 && (
            <tr>
              <td colSpan={6} className="muted">
                No enrolled students.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  )
}

export default function SectionDay() {
  const { id } = useParams()
  return <SectionDayView key={id} id={id} />
}
