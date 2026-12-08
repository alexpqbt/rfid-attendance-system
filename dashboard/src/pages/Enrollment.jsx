import { useCallback, useEffect, useState } from 'react'
import { ErrorText } from '../components/ErrorText.jsx'
import { supabase } from '../supabaseClient'

export default function Enrollment() {
  const [sections, setSections] = useState([])
  const [students, setStudents] = useState([])
  const [sectionId, setSectionId] = useState('')
  const [enrolledIds, setEnrolledIds] = useState(new Set())
  const [toAdd, setToAdd] = useState('')
  const [error, setError] = useState(null)

  useEffect(() => {
    Promise.all([
      supabase.from('sections').select('id,code,name').order('code'),
      supabase.from('students').select('id,student_no,full_name,active').order('full_name'),
    ]).then(([s, st]) => {
      setError(s.error || st.error)
      setSections(s.data ?? [])
      setStudents(st.data ?? [])
      if (s.data?.length) setSectionId((cur) => cur || s.data[0].id)
    })
  }, [])

  const loadEnrollments = useCallback(async () => {
    if (!sectionId) return
    const { data, error } = await supabase.from('enrollments').select('student_id').eq('section_id', sectionId)
    setError(error)
    setEnrolledIds(new Set((data ?? []).map((e) => e.student_id)))
  }, [sectionId])

  useEffect(() => {
    loadEnrollments()
  }, [loadEnrollments])

  async function add(e) {
    e.preventDefault()
    if (!toAdd) return
    const { error } = await supabase.from('enrollments').insert({ section_id: sectionId, student_id: toAdd })
    setError(error)
    if (!error) {
      setToAdd('')
      await loadEnrollments()
    }
  }

  async function remove(studentId) {
    const { error } = await supabase
      .from('enrollments')
      .delete()
      .eq('section_id', sectionId)
      .eq('student_id', studentId)
    setError(error)
    if (!error) await loadEnrollments()
  }

  const enrolled = students.filter((s) => enrolledIds.has(s.id))
  const available = students.filter((s) => !enrolledIds.has(s.id))

  return (
    <section>
      <h1>Enrollment</h1>
      <ErrorText error={error} />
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
      </div>
      {sectionId && (
        <>
          <form className="row-form" onSubmit={add}>
            <select aria-label="Student to enroll" value={toAdd} onChange={(e) => setToAdd(e.target.value)}>
              <option value="">(select student)</option>
              {available.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} ({s.student_no}){s.active ? '' : ' — inactive'}
                </option>
              ))}
            </select>
            <button type="submit" disabled={!toAdd}>
              Enroll
            </button>
          </form>
          <h2>Enrolled ({enrolled.length})</h2>
          <table>
            <thead>
              <tr>
                <th>Student No</th>
                <th>Name</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {enrolled.map((s) => (
                <tr key={s.id}>
                  <td>{s.student_no}</td>
                  <td>{s.full_name}</td>
                  <td className="actions">
                    <button type="button" onClick={() => remove(s.id)}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
              {enrolled.length === 0 && (
                <tr>
                  <td colSpan={3} className="muted">
                    No students enrolled.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </>
      )}
    </section>
  )
}
