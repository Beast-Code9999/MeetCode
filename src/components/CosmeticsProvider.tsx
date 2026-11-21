import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { CosmeticsContext } from '../lib/contexts'
import { supabase } from '../lib/supabase'
import type { Cosmetic } from '../lib/types'
import { useAuth } from '../hooks/useAuth'

export function CosmeticsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const uid = session?.user.id
  const [byId, setById] = useState(new Map<string, Cosmetic>())
  const [owned, setOwned] = useState(new Set<string>())
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    supabase.from('cosmetics').select('*').then(({ data }) => {
      if (!cancelled && data) setById(new Map((data as Cosmetic[]).map((c) => [c.id, c])))
    })
    return () => {
      cancelled = true
    }
  }, [version])

  useEffect(() => {
    if (!uid) return
    let cancelled = false
    supabase.from('user_cosmetics').select('cosmetic_id').eq('user_id', uid).then(({ data }) => {
      if (!cancelled && data) setOwned(new Set(data.map((d) => d.cosmetic_id as string)))
    })
    return () => {
      cancelled = true
    }
  }, [uid, version])

  const refreshOwned = useCallback(() => setVersion((v) => v + 1), [])
  const value = useMemo(() => ({ byId, owned, refreshOwned }), [byId, owned, refreshOwned])
  return <CosmeticsContext.Provider value={value}>{children}</CosmeticsContext.Provider>
}
