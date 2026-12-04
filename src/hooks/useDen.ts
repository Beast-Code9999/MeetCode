import { useCallback, useEffect, useState } from 'react'
import type { CrocUser } from '../lib/cosmetics'
import type { Placed } from '../lib/den'
import { supabase } from '../lib/supabase'

export interface DenData {
  owner: CrocUser & { id: string; username: string; mp: number }
  /** null = never decorated (show the starter room) */
  layout: Placed[] | null
  wall: string
  floor: string
  updated_at: string | null
  likes: number
  liked: boolean
  /** newest first, max 8 */
  visitors: string[]
}

/** SPEC §33 one den: load it, save your own, cheer a friend's. */
export function useDen(username: string | undefined) {
  const [den, setDen] = useState<DenData | null | undefined>(undefined)
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    if (!username) return
    let cancelled = false
    void supabase.rpc('get_den', { p_username: username }).then(({ data, error }) => {
      if (!cancelled) setDen(error ? null : ((data as DenData | null) ?? null))
    })
    return () => {
      cancelled = true
    }
  }, [username, tick])

  const save = useCallback(async (layout: Placed[], wall: string, floor: string) => {
    const { error } = await supabase.rpc('save_den', { p_layout: layout, p_wall: wall, p_floor: floor })
    if (!error) reload()
    return error?.message ?? null
  }, [reload])

  const like = useCallback(async () => {
    if (!den) return 'No den'
    const { error } = await supabase.rpc('like_den', { p_owner: den.owner.id })
    if (!error) reload()
    return error?.message ?? null
  }, [den, reload])

  return { den, reload, save, like }
}
