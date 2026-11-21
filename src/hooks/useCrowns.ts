import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { uniqueTopic } from '../lib/realtime'
import type { Crown } from '../lib/types'

/** All crowns (King of the Hill, SPEC §13), live. */
export function useCrowns(): Map<string, Crown> {
  const [crowns, setCrowns] = useState(new Map<string, Crown>())
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let cancelled = false
    supabase.from('crowns').select('problem_id, holder, runtime_ms, code_length, since').then(({ data }) => {
      if (!cancelled && data) setCrowns(new Map((data as Crown[]).map((c) => [c.problem_id, c])))
    })
    return () => {
      cancelled = true
    }
  }, [version])
  useEffect(() => {
    const ch = supabase.channel(uniqueTopic('crowns')).on('postgres_changes', { event: '*', schema: 'public', table: 'crowns' }, () => setVersion((v) => v + 1)).subscribe()
    return () => {
      void supabase.removeChannel(ch)
    }
  }, [])
  return crowns
}
