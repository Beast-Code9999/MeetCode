import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { LeaderboardContext } from '../lib/contexts'
import { supabase } from '../lib/supabase'
import { uniqueTopic } from '../lib/realtime'
import type { LeaderRow } from '../lib/types'
import { useAuth } from '../hooks/useAuth'

async function queryLeaderboard(): Promise<LeaderRow[] | null> {
  const { data, error } = await supabase.from('leaderboard').select('*')
  return error ? null : (data as LeaderRow[])
}

/** Keeps the leaderboard live app-wide via the `leaderboard` Realtime channel (SPEC §20.3). */
export function LeaderboardProvider({ children }: { children: ReactNode }) {
  const { session, refreshProfile } = useAuth()
  const uid = session?.user.id
  const [all, setAll] = useState<LeaderRow[]>([])
  const [loading, setLoading] = useState(true)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const apply = useCallback((list: LeaderRow[] | null) => {
    if (!list) return
    setAll(list)
    setLoading(false)
  }, [])

  const refresh = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void queryLeaderboard().then(apply), 250)
  }, [apply])

  useEffect(() => {
    if (!uid) return
    queryLeaderboard().then(apply)
    const channel = supabase
      .channel(uniqueTopic('leaderboard'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (payload) => {
        if ((payload.new as { id?: string } | undefined)?.id === uid) void refreshProfile()
        refresh()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crowns' }, refresh)
      .subscribe()
    return () => {
      clearTimeout(timer.current)
      void supabase.removeChannel(channel)
    }
  }, [uid, apply, refresh, refreshProfile])

  // A guest's own row comes back flagged (SPEC §25): it powers their stats, but never sits on the board.
  const rows = useMemo(() => all.filter((r) => !r.is_guest), [all])
  const byId = useMemo(() => new Map(all.map((r) => [r.id, r])), [all])
  const value = useMemo(() => ({ rows, byId, loading, refresh }), [rows, byId, loading, refresh])
  return <LeaderboardContext.Provider value={value}>{children}</LeaderboardContext.Provider>
}
