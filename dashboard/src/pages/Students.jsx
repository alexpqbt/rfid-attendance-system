import { useCallback, useEffect, useState } from 'react'
import { ErrorText } from '../components/ErrorText.jsx'
import { formatDateTime } from '../lib/time.js'
import { normalizeUid } from '../lib/uid.js'
import { supabase } from '../supabaseClient'

const EMPTY = { student_no: '', full_name: '', card_uid: '', active: true }

/** Validates form values; returns [row, errorString]. */
function toRow(form) {
  const card = form.card_uid.trim()
  const uid = card === '' ? null : normalizeUid(card)
  if (card !== '' && !uid) return [null, 'Card UID must be 8 hex characters (e.g. A1B2C3D4).']
  return [{ student_no: form.student_no.trim(), full_name: form.full_name.trim(), card_uid: uid, active: form.active }, null]
}

function StudentForm({ value, onChange, submitLabel, onSubmit, onCancel }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  return (
    <form
      className="row-form"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      <input aria-label="Student No" placeholder="Student No" required value={value.student_no} onChange={set('student_no')} />
      <input aria-label="Full name" placeholder="Full name" required value={value.full_name} onChange={set('full_name')} />
      <input aria-label="Card UID" placeholder="Card UID" className="mono" value={value.card_uid} onChange={set('card_uid')} />
      <label className="inline">
        <input type="checkbox" checked={value.active} onChange={set('active')} /> Active
      </label>
      <button type="submit">{submitLabel}</button>
      {onCancel && (
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  )
}

export default function Students() {
  const [students, setStudents] = useState([])
  const [unknown, setUnknown] = useState([])
  const [newForm, setNewForm] = useState(EMPTY)
  const [editId, setEditId] = useState(null)
  const [editForm, setEditForm] = useState(EMPTY)
  const [assignTo, setAssignTo] = useState({})
  const [filter, setFilter] = useState('')
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    const [s, u] = await Promise.all([
      supabase.from('students').select('id,student_no,full_name,card_uid,active').order('full_name'),
      supabase
        .from('attendance_events')
        .select('card_uid,created_at,section:sections(code)')
        .eq('status', 'unknown_card')
        .order('created_at', { ascending: false })
        .limit(200),
    ])
    setError(s.error || u.error)
    const list = s.data ?? []
    setStudents(list)
    // latest tap per UID, excluding UIDs already assigned
    const assigned = new Set(list.map((x) => x.card_uid).filter(Boolean))
    const seen = new Map()
    for (const e of u.data ?? []) {
      if (!assigned.has(e.card_uid) && !seen.has(e.card_uid)) seen.set(e.card_uid, e)
    }
    setUnknown([...seen.values()])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function create() {
    const [row, msg] = toRow(newForm)
    if (msg) return setError(msg)
    const { error } = await supabase.from('students').insert(row)
    setError(error)
    if (!error) {
      setNewForm(EMPTY)
      await load()
    }
  }

  async function save() {
    const [row, msg] = toRow(editForm)
    if (msg) return setError(msg)
    const { error } = await supabase.from('students').update(row).eq('id', editId)
    setError(error)
    if (!error) {
      setEditId(null)
      await load()
    }
  }

  async function remove(s) {
    if (!window.confirm(`Delete ${s.full_name}? Their enrollments are removed; past taps are kept without the student link.`)) return
    const { error } = await supabase.from('students').delete().eq('id', s.id)
    setError(error)
    if (!error) await load()
  }

  async function assign(uid) {
    const studentId = assignTo[uid]
    if (!studentId) return setError('Select a student to assign.')
    const { error } = await supabase.from('students').update({ card_uid: uid }).eq('id', studentId)
    setError(error)
    if (!error) await load()
  }

  const q = filter.trim().toLowerCase()
  const visible = q
    ? students.filter((s) => [s.student_no, s.full_name, s.card_uid ?? ''].some((v) => v.toLowerCase().includes(q)))
    : students

  return (
    <section>
      <h1>Students</h1>
      <ErrorText error={error} />

      <h2>New student</h2>
      <StudentForm value={newForm} onChange={setNewForm} submitLabel="Add" onSubmit={create} />

      <h2>Recent unknown cards</h2>
      {unknown.length === 0 ? (
        <p className="muted">None.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Card UID</th>
              <th>Last tap</th>
              <th>Section</th>
              <th>Assign to</th>
            </tr>
          </thead>
          <tbody>
            {unknown.map((u) => (
              <tr key={u.card_uid}>
                <td className="mono">{u.card_uid}</td>
                <td>{formatDateTime(u.created_at)}</td>
                <td>{u.section?.code}</td>
                <td className="actions">
                  <select
                    aria-label={`Student for ${u.card_uid}`}
                    value={assignTo[u.card_uid] ?? ''}
                    onChange={(e) => setAssignTo({ ...assignTo, [u.card_uid]: e.target.value })}
                  >
                    <option value="">(select student)</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.student_no}){s.card_uid ? ` — replaces ${s.card_uid}` : ''}
                      </option>
                    ))}
                  </select>
                  <button type="button" onClick={() => assign(u.card_uid)}>
                    Assign
                  </button>
                  <button type="button" onClick={() => setNewForm({ ...newForm, card_uid: u.card_uid })}>
                    Use for new student
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>All students</h2>
      <input aria-label="Filter" placeholder="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <table>
        <thead>
          <tr>
            <th>Student No</th>
            <th>Name</th>
            <th>Card UID</th>
            <th>Active</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {visible.map((s) =>
            editId === s.id ? (
              <tr key={s.id}>
                <td colSpan={5}>
                  <StudentForm
                    value={editForm}
                    onChange={setEditForm}
                    submitLabel="Save"
                    onSubmit={save}
                    onCancel={() => setEditId(null)}
                  />
                </td>
              </tr>
            ) : (
              <tr key={s.id}>
                <td>{s.student_no}</td>
                <td>{s.full_name}</td>
                <td className="mono">{s.card_uid}</td>
                <td>{s.active ? 'yes' : 'no'}</td>
                <td className="actions">
                  <button
                    type="button"
                    onClick={() => {
                      setEditId(s.id)
                      setEditForm({ ...s, card_uid: s.card_uid ?? '' })
                    }}
                  >
                    Edit
                  </button>
                  <button type="button" onClick={() => remove(s)}>
                    Delete
                  </button>
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </section>
  )
}
