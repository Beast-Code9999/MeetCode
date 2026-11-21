import { useCallback, useEffect, useState } from 'react'
import type { PowerupKey } from '../lib/shop'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'

export function useInventory() {
  const { profile } = useAuth()
  const uid = profile?.id
  const [inv, setInv] = useState<Record<string, number>>({})
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  useEffect(() => {
    if (!uid) return
    let cancelled = false
    supabase.from('powerup_inventory').select('powerup, qty').eq('user_id', uid).then(({ data }) => {
      if (!cancelled && data) setInv(Object.fromEntries(data.map((r) => [r.powerup, r.qty])))
    })
    return () => {
      cancelled = true
    }
  }, [uid, version, profile?.coins])
  return { inv: inv as Partial<Record<PowerupKey, number>>, reload }
}
