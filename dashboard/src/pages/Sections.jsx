import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/context.js'
import { ErrorText } from '../components/ErrorText.jsx'
import { supabase } from '../supabaseClient'

const EMPTY = { code: '', name: '', term: '', teacher_id: '', active: true }

function SectionForm({ initial, profiles, submitLabel, onSubmit, onCancel }) {
  const [form, setForm] = useState(initial)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  return (
    <form
      className="row-form"
      onSubmit={async (e) => {
        e.preventDefault()
        const ok = await onSubmit({
          code: form.code.trim(),
          name: form.name.trim(),
          term: form.term.trim(),
          teacher_id: form.teacher_id || null,
          active: form.active,
        })
        if (ok && !onCancel) setForm(EMPTY)
      }}
    >
      <input aria-label="Code" placeholder="Code (e.g. CS101-A)" required value={form.code} onChange={set('code')} />
      <input aria-label="Name" placeholder="Name" required value={form.name} onChange={set('name')} />
      <input aria-label="Term" placeholder="Term" value={form.term} onChange={set('term')} />
      <select aria-label="Teacher" value={form.teacher_id} onChange={set('teacher_id')}>
        <option value="">(no teacher)</option>
        {profiles.map((p) => (
          <option key={p.id} value={p.id}>
            {p.full_name || p.id} ({p.role})
          </option>
        ))}
      </select>
      <label className="inline">
        <input type="checkbox" checked={form.active} onChange={set('active')} /> Active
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

export default function Sections() {
  const { role, profile } = useAuth()
  const isAdmin = role === 'admin'
  const [sections, setSections] = useState([])
  const [profiles, setProfiles] = useState([])
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const [s, p] = await Promise.all([
      supabase.from('sections').select('id,code,name,term,teacher_id,active').order('code'),
      isAdmin
        ? supabase.from('profiles').select('id,full_name,role').order('full_name')
        : Promise.resolve({ data: profile ? [profile] : [], error: null }),
    ])
    setError(s.error || p.error)
    setSections(s.data ?? [])
    setProfiles(p.data ?? [])
    setLoading(false)
  }, [isAdmin, profile])

  useEffect(() => {
    load()
  }, [load])

  const teacherName = (id) => {
    const p = profiles.find((x) => x.id === id)
    return p ? p.full_name || p.id : id ? '(unknown)' : ''
  }

  async function create(values) {
    const { error } = await supabase.from('sections').insert(values)
    setError(error)
    if (!error) await load()
    return !error
  }

  async function update(id, values) {
    const { error } = await supabase.from('sections').update(values).eq('id', id)
    setError(error)
    if (!error) {
      setEditing(null)
      await load()
    }
    return !error
  }

  async function remove(s) {
    if (!window.confirm(`Delete section ${s.code}?`)) return
    const { error } = await supabase.from('sections').delete().eq('id', s.id)
    setError(error)
    if (!error) await load()
  }

  return (
    <section>
      <h1>Sections</h1>
      <ErrorText error={error} />
      {isAdmin && (
        <>
          <h2>New section</h2>
          <SectionForm initial={EMPTY} profiles={profiles} submitLabel="Add" onSubmit={create} />
        </>
      )}
      {loading ? (
        <p className="muted">Loading…</p>
      ) : sections.length === 0 ? (
        <p className="muted">No sections.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Term</th>
              <th>Teacher</th>
              <th>Active</th>
              {isAdmin && <th />}
            </tr>
          </thead>
          <tbody>
            {sections.map((s) =>
              editing === s.id ? (
                <tr key={s.id}>
                  <td colSpan={6}>
                    <SectionForm
                      initial={{ ...s, teacher_id: s.teacher_id ?? '' }}
                      profiles={profiles}
                      submitLabel="Save"
                      onSubmit={(v) => update(s.id, v)}
                      onCancel={() => setEditing(null)}
                    />
                  </td>
                </tr>
              ) : (
                <tr key={s.id}>
                  <td>
                    <Link to={`/sections/${s.id}`}>{s.code}</Link>
                  </td>
                  <td>{s.name}</td>
                  <td>{s.term}</td>
                  <td>{teacherName(s.teacher_id)}</td>
                  <td>{s.active ? 'yes' : 'no'}</td>
                  {isAdmin && (
                    <td className="actions">
                      <button type="button" onClick={() => setEditing(s.id)}>
                        Edit
                      </button>
                      <button type="button" onClick={() => remove(s)}>
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ),
            )}
          </tbody>
        </table>
      )}
    </section>
  )
}
