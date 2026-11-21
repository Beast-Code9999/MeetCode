import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { DailyProblem } from '../lib/types'

let cache: { day: string; data: DailyProblem } | null = null

/** Today's Daily Problem (ensure_daily picks one lazily if the cron hasn't run yet). */
export function useDaily(): DailyProblem | null {
  const [daily, setDaily] = useState<DailyProblem | null>(cache?.data ?? null)
  useEffect(() => {
    let cancelled = false
    supabase.rpc('ensure_daily').then(({ data }) => {
      if (cancelled || !data) return
      cache = { day: (data as DailyProblem).day, data: data as DailyProblem }
      setDaily(data as DailyProblem)
    })
    return () => {
      cancelled = true
    }
  }, [])
  return daily
}
