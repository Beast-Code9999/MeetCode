import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AuthContext } from '../lib/contexts'
import { signupErrorText } from '../lib/guest'
import { supabase } from '../lib/supabase'
import { PROFILE_COLUMNS, type Profile } from '../lib/types'

async function queryProfile(id: string): Promise<Profile | null> {
  const { data } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', id)
    .maybeSingle()
  return data as unknown as Profile | null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const uid = session?.user.id
  // Signing up keeps the same user id (SPEC §25), so also refetch when the account stops being anonymous.
  const anonymous = session?.user.is_anonymous ?? false

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (!data.session) setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      if (!s) {
        setProfile(null)
        setLoading(false)
      }
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const applyProfile = useCallback((p: Profile | null) => {
    setProfile(p)
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!uid) return
    let cancelled = false
    queryProfile(uid).then((p) => !cancelled && applyProfile(p))
    return () => {
      cancelled = true
    }
  }, [uid, anonymous, applyProfile])

  // Stable identities so consumers' effects (e.g. the realtime channel) don't resubscribe.
  const refreshProfile = useCallback(async () => {
    if (uid) applyProfile(await queryProfile(uid))
  }, [uid, applyProfile])
  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
  }, [])
  const continueAsGuest = useCallback(async () => {
    const { error } = await supabase.auth.signInAnonymously()
    return error ? signupErrorText(error.code, error.message) : null
  }, [])
  const leaveGuest = useCallback(async () => {
    await supabase.rpc('discard_guest')
    await supabase.auth.signOut()
  }, [])

  const isGuest = profile?.is_guest ?? anonymous
  const value = useMemo(
    () => ({ session, profile, loading, isGuest, refreshProfile, signOut, continueAsGuest, leaveGuest }),
    [session, profile, loading, isGuest, refreshProfile, signOut, continueAsGuest, leaveGuest],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
