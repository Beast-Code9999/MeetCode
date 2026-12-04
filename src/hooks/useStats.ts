import { useEffect, useState } from 'react'
import { fetchAll } from '../lib/fetchAll'
import type { MpEvent, UserStat } from '../lib/stats'
import { supabase } from '../lib/supabase'
import { darwinDayStart, darwinWeekStart } from '../lib/time'

export type StatsRange = 'week' | 'month' | 'all'
export const RANGES: { id: StatsRange; label: string }[] = [
  { id: 'week', label: 'This week' },
  { id: 'month', label: '30 days' },
  { id: 'all', label: 'All time' },
]

export interface GroupStats {
  users: UserStat[]
  group: {
    busiest: { day: string; n: number } | null
    popular: { problem: string; n: number } | null
    feared: { problem: string; rate: number; n: number } | null
  }
  first_tries: Record<string, Record<string, boolean>>
}

export function rangeStart(range: StatsRange, now = Date.now(), joined?: string): number {
  if (range === 'week') return darwinWeekStart(new Date(now)).getTime()
  if (range === 'month') return darwinDayStart(new Date(now)).getTime() - 30 * 86400_000  // day-aligned, so it doesn't refetch every minute
  return joined ? new Date(joined).getTime() : now - 365 * 86400_000
}

/** SPEC §30 Group stats + the MP history behind the race chart, for a time window. Refetches when `version` changes. */
export function useStats(range: StatsRange, since: number, version: unknown) {
  const [state, setState] = useState<{ key: string; stats: GroupStats | null; events: MpEvent[] }>({ key: '', stats: null, events: [] })
  const key = `${range}|${since}`
  useEffect(() => {
    let cancelled = false
    const iso = new Date(since).toISOString()
    Promise.all([
      supabase.rpc('get_group_stats', { p_since: iso }),
      fetchAll<MpEvent>((from, to) => supabase.from('mp_events').select('user_id, delta, created_at').gte('created_at', iso).order('created_at').range(from, to)),
    ]).then(([s, events]) => {
      if (!cancelled) setState({ key, stats: (s.data as GroupStats) ?? null, events })
    })
    return () => {
      cancelled = true
    }
  }, [key, since, version])
  return { stats: state.stats, events: state.events, loading: state.key !== key }
}
