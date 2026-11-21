import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export interface Mission {
  key: string
  kind: 'solo' | 'social' | 'rival'
  title: string
  target: number
  progress: number
  claimed: boolean
  reward: { kind: string; amount?: number }
}
export interface MissionState {
  day: string
  missions: Mission[]
  chest_claimed: boolean
  ends_at: string
}

/** Today's three missions; refreshes when `version` changes (e.g. MP/XP/coins moved) and every 30s. */
export function useMissions(version: unknown) {
  const [state, setState] = useState<MissionState | null>(null)
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((t) => t + 1), [])
  useEffect(() => {
    let cancelled = false
    supabase.rpc('get_missions').then(({ data }) => {
      if (!cancelled && data) setState(data as MissionState)
    })
    return () => {
      cancelled = true
    }
  }, [version, tick])
  useEffect(() => {
    const t = setInterval(reload, 30_000)
    return () => clearInterval(t)
  }, [reload])
  return { state, reload }
}
