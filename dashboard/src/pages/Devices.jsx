import { useCallback, useEffect, useState } from 'react'
import { ErrorText } from '../components/ErrorText.jsx'
import { formatDateTime } from '../lib/time.js'
import { supabase } from '../supabaseClient'

// key_hash is not granted to clients: select explicit columns, never '*'.
const DEVICE_COLUMNS = 'id,name,section_id,created_at'

export default function Devices() {
  const [devices, setDevices] = useState([])
  const [sections, setSections] = useState([])
  const [name, setName] = useState('')
  const [sectionId, setSectionId] = useState('')
  const [created, setCreated] = useState(null) // { id, name, device_key } — shown once, never stored
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    const [d, s] = await Promise.all([
      supabase.from('devices').select(DEVICE_COLUMNS).order('created_at'),
      supabase.from('sections').select('id,code,name').order('code'),
    ])
    setError(d.error || s.error)
    setDevices(d.data ?? [])
    setSections(s.data ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function create(e) {
    e.preventDefault()
    const { data, error } = await supabase.rpc('create_device', { p_name: name.trim(), p_section_id: sectionId })
    setError(error)
    if (error) return
    setCreated({ id: data.id, name: name.trim(), device_key: data.device_key })
    setName('')
    setSectionId('')
    await load()
  }

  async function rebind(id, newSectionId) {
    const { error } = await supabase.from('devices').update({ section_id: newSectionId }).eq('id', id)
    setError(error)
    await load()
  }

  async function remove(d) {
    if (!window.confirm(`Delete device "${d.name}"? Its key stops working immediately.`)) return
    const { error } = await supabase.from('devices').delete().eq('id', d.id)
    setError(error)
    if (!error) await load()
  }

  return (
    <section>
      <h1>Devices</h1>
      <ErrorText error={error} />

      {created && (
        <div className="key-box" role="status">
          <p>
            Device key for <strong>{created.name}</strong>. Copy it into the firmware (<code>DEVICE_KEY</code>) now; it
            cannot be shown again.
          </p>
          <pre className="mono" data-testid="device-key">
            {created.device_key}
          </pre>
          <button type="button" onClick={() => navigator.clipboard?.writeText(created.device_key)}>
            Copy
          </button>{' '}
          <button type="button" onClick={() => setCreated(null)}>
            Done
          </button>
        </div>
      )}

      <h2>New device</h2>
      <form className="row-form" onSubmit={create}>
        <input aria-label="Device name" placeholder="Name" required value={name} onChange={(e) => setName(e.target.value)} />
        <select aria-label="Section" required value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
          <option value="">(select section)</option>
          {sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} — {s.name}
            </option>
          ))}
        </select>
        <button type="submit">Create</button>
      </form>

      <h2>Devices</h2>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Section</th>
            <th>Created</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {devices.map((d) => (
            <tr key={d.id}>
              <td>{d.name}</td>
              <td>
                <select aria-label={`Section for ${d.name}`} value={d.section_id} onChange={(e) => rebind(d.id, e.target.value)}>
                  {sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code}
                    </option>
                  ))}
                </select>
              </td>
              <td>{formatDateTime(d.created_at)}</td>
              <td className="actions">
                <button type="button" onClick={() => remove(d)}>
                  Delete
                </button>
              </td>
            </tr>
          ))}
          {devices.length === 0 && (
            <tr>
              <td colSpan={4} className="muted">
                No devices.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  )
}
