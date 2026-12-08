import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabaseClient'
import { AuthContext } from './context.js'

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)
  // Profile tagged with the user id it was loaded for; loading = mismatch.
  const [loaded, setLoaded] = useState({ userId: null, profile: null })

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setReady(true)
    })
    // No awaited Supabase calls inside this callback (auth lock); profile loads in a separate effect.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setReady(true)
    })
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  const userId = session?.user?.id ?? null

  useEffect(() => {
    if (!userId) return
    let active = true
    supabase
      .from('profiles')
      .select('id,full_name,role')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (active) setLoaded({ userId, profile: error ? null : data })
      })
    return () => {
      active = false
    }
  }, [userId])

  const signIn = useCallback(async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error }
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
  }, [])

  const value = useMemo(() => {
    const profile = userId && loaded.userId === userId ? loaded.profile : null
    return {
      session,
      user: session?.user ?? null,
      profile,
      role: profile?.role ?? null,
      loading: !ready || (userId !== null && loaded.userId !== userId),
      signIn,
      signOut,
    }
  }, [session, userId, loaded, ready, signIn, signOut])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
