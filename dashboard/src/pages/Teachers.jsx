import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth/context.js'
import { ErrorText } from '../components/ErrorText.jsx'
import { supabase } from '../supabaseClient'

export default function Teachers() {
  const { user } = useAuth()
  const [profiles, setProfiles] = useState([])
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('profiles').select('id,full_name,role,created_at').order('full_name')
    setError(error)
    setProfiles(data ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function setRole(id, role) {
    const { error } = await supabase.from('profiles').update({ role }).eq('id', id)
    setError(error)
    await load()
  }

  return (
    <section>
      <h1>Teachers</h1>
      <p className="muted">Accounts are created in Supabase Auth (Studio or invite); new accounts start as teacher.</p>
      <ErrorText error={error} />
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>User ID</th>
            <th>Role</th>
          </tr>
        </thead>
        <tbody>
          {profiles.map((p) => (
            <tr key={p.id}>
              <td>{p.full_name || '(no name)'}</td>
              <td className="mono">{p.id}</td>
              <td>
                <select
                  aria-label={`Role for ${p.full_name || p.id}`}
                  value={p.role}
                  disabled={p.id === user?.id}
                  title={p.id === user?.id ? 'Cannot change your own role' : undefined}
                  onChange={(e) => setRole(p.id, e.target.value)}
                >
                  <option value="teacher">teacher</option>
                  <option value="admin">admin</option>
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
