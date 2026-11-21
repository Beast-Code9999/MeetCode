import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { uniqueTopic } from '../lib/realtime'
import type { Bounty } from '../lib/types'

/** Open bounties, kept live via Realtime. */
export function useBounties(problemId?: string) {
  const [bounties, setBounties] = useState<Bounty[]>([])
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    let q = supabase.from('bounties').select('*').eq('status', 'open').gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false })
    if (problemId) q = q.eq('problem_id', problemId)
    q.then(({ data }) => {
      if (!cancelled && data) setBounties(data as Bounty[])
    })
    return () => {
      cancelled = true
    }
  }, [problemId, version])

  useEffect(() => {
    const channel = supabase
      .channel(uniqueTopic(`bounties:${problemId ?? 'all'}`))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bounties' }, reload)
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [problemId, reload])

  return { bounties, reload }
}
