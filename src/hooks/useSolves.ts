import { useEffect, useState } from 'react'
import { fetchAll } from '../lib/fetchAll'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'

export interface SolveStats {
  counts: Record<string, number>
  mine: Set<string>
  /** everyone's solves (members only, by RLS): for friends on the quest map and head-to-heads */
  byUser: Map<string, Set<string>>
  loading: boolean
}

/** Solve counts per problem + which ones the current user has solved. */
export function useSolves(version = 0): SolveStats {
  const { session } = useAuth()
  const uid = session?.user.id
  const [state, setState] = useState<SolveStats>({ counts: {}, mine: new Set(), byUser: new Map(), loading: true })

  useEffect(() => {
    let cancelled = false
    fetchAll<{ user_id: string; problem_id: string }>((from, to) => supabase.from('solves').select('user_id, problem_id').order('user_id').order('problem_id').range(from, to))
      .then((data) => {
        if (cancelled) return
        const counts: Record<string, number> = {}
        const mine = new Set<string>()
        const byUser = new Map<string, Set<string>>()
        for (const s of data) {
          counts[s.problem_id] = (counts[s.problem_id] ?? 0) + 1
          if (s.user_id === uid) mine.add(s.problem_id)
          ;(byUser.get(s.user_id) ?? byUser.set(s.user_id, new Set()).get(s.user_id)!).add(s.problem_id)
        }
        setState({ counts, mine, byUser, loading: false })
      })
    return () => {
      cancelled = true
    }
  }, [uid, version])

  return state
}
