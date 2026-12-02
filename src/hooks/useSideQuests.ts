import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'

export type SideProgress = Record<string, { progress: number; claimed: boolean }>

/** SPEC §28.4: side quest progress (computed server-side from real submissions) + claiming the chest. */
export function useSideQuests() {
  const { profile, refreshProfile } = useAuth()
  const [state, setState] = useState<SideProgress>({})
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!profile) return
    let cancelled = false
    supabase.rpc('my_side_quests').then(({ data }) => {
      if (!cancelled && data) setState(data as SideProgress)
    })
    return () => {
      cancelled = true
    }
  }, [profile?.id, profile?.mp, profile?.coins, version]) // eslint-disable-line react-hooks/exhaustive-deps
  const claim = useCallback(async (id: string) => {
    const { data, error } = await supabase.rpc('claim_side_quest', { p_id: id })
    if (error) return { error: error.message }
    setVersion((v) => v + 1)
    void refreshProfile()
    return { reward: data as { coins: number; xp: number } }
  }, [refreshProfile])
  return { progress: state, claim, reload: () => setVersion((v) => v + 1) }
}
