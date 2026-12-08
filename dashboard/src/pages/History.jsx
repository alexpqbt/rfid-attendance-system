import { useEffect, useState } from 'react'
import { ErrorText } from '../components/ErrorText.jsx'
import { downloadCsv, toCsv } from '../lib/csv.js'
import { addDays, formatDuration, formatTime, today } from '../lib/time.js'
import { supabase } from '../supabaseClient'

export default function History() {
  const [sections, setSections] = useState([])
  const [sectionId, setSectionId] = useState('')
  const [from, setFrom] = useState(() => addDays(today(), -6))
  const [to, setTo] = useState(() => today())
  const [rows, setRows] = useState([])
  const [names, setNames] = useState(new Map())
  const [error, setError] = useState(null)

  useEffect(() => {
    supabase
      .from('sections')
      .select('id,code,name')
      .order('code')
      .then(({ data, error }) => {
        setError(error)
        setSections(data ?? [])
        if (data?.length) setSectionId((cur) => cur || data[0].id)
      })
  }, [])

  useEffect(() => {
    if (!sectionId || !from || !to) return
    let active = true
    Promise.all([
      supabase
        .from('daily_attendance')
        .select('student_id,local_date,first_in,last_out,tap_count,minutes_in')
        .eq('section_id', sectionId)
        .gte('local_date', from)
        .lte('local_date', to)
        .order('local_date'),
      supabase.from('enrollments').select('student:students(id,student_no,full_name)').eq('section_id', sectionId),
    ]).then(([d, r]) => {
      if (!active) return
      setError(d.error || r.error)
      setNames(new Map((r.data ?? []).map((x) => x.student).filter(Boolean).map((s) => [s.id, s])))
      setRows(d.data ?? [])
    })
    return () => {
      active = false
    }
  }, [sectionId, from, to])

  const sorted = [...rows].sort(
    (a, b) =>
      a.local_date.localeCompare(b.local_date) ||
      (names.get(a.student_id)?.full_name ?? '').localeCompare(names.get(b.student_id)?.full_name ?? ''),
  )
  const code = sections.find((s) => s.id === sectionId)?.code ?? sectionId

  function exportCsv() {
    downloadCsv(
      `${code}_${from}_${to}.csv`,
      toCsv([
        ['Section', 'Date', 'Student No', 'Name', 'First in', 'Last out', 'Taps', 'Minutes'],
        ...sorted.map((r) => {
          const s = names.get(r.student_id)
          return [code, r.local_date, s?.student_no ?? '', s?.full_name ?? r.student_id, formatTime(r.first_in), formatTime(r.last_out), r.tap_count, r.minutes_in]
        }),
      ]),
    )
  }

  return (
    <section>
      <h1>History</h1>
      <div className="toolbar">
        <label>
          Section{' '}
          <select value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          From <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          To <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button type="button" onClick={exportCsv} disabled={sorted.length === 0}>
          Export CSV
        </button>
      </div>
      <ErrorText error={error} />
      <p className="muted">Only students with at least one tap appear per day.</p>
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Student No</th>
            <th>Name</th>
            <th>First in</th>
            <th>Last out</th>
            <th>Taps</th>
            <th>Duration</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const s = names.get(r.student_id)
            return (
              <tr key={`${r.local_date}-${r.student_id}`}>
                <td>{r.local_date}</td>
                <td>{s?.student_no ?? ''}</td>
                <td>{s?.full_name ?? '(not enrolled)'}</td>
                <td>{formatTime(r.first_in)}</td>
                <td>{formatTime(r.last_out)}</td>
                <td>{r.tap_count}</td>
                <td>{formatDuration(r.minutes_in)}</td>
              </tr>
            )
          })}
          {sorted.length === 0 && (
            <tr>
              <td colSpan={7} className="muted">
                No attendance in range.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  )
}
