import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'

export interface SolveStats {
  counts: Record<string, number>
  mine: Set<string>
  loading: boolean
}

/** Solve counts per problem + which ones the current user has solved. */
export function useSolves(version = 0): SolveStats {
  const { session } = useAuth()
  const uid = session?.user.id
  const [state, setState] = useState<SolveStats>({ counts: {}, mine: new Set(), loading: true })

  useEffect(() => {
    let cancelled = false
    supabase
      .from('solves')
      .select('user_id, problem_id')
      .then(({ data }) => {
        if (cancelled || !data) return
        const counts: Record<string, number> = {}
        const mine = new Set<string>()
        for (const s of data) {
          counts[s.problem_id] = (counts[s.problem_id] ?? 0) + 1
          if (s.user_id === uid) mine.add(s.problem_id)
        }
        setState({ counts, mine, loading: false })
      })
    return () => {
      cancelled = true
    }
  }, [uid, version])

  return state
}
