import { useCallback, useEffect, useState } from 'react'
import type { CrocUser } from '../lib/cosmetics'
import { supabase } from '../lib/supabase'
import type { Access } from '../lib/types'
import { useAuth } from './useAuth'

export interface AdminUser extends CrocUser {
  id: string
  username: string | null
  avatar_url: string | null
  email: string | null
  provider: string
  created_at: string
  last_sign_in_at: string | null
  access: Access
  access_note: string | null
  access_requested_at: string | null
  access_reviewed_at: string | null
  is_admin: boolean
  mp: number
  coins: number
  xp: number
  streak: number
  freezes: number
  status: string | null
  last_active_day: string | null
  solved: number
}
const PENDING_EVENT = 'meetcode:pending-changed'

export interface AdminData { users: AdminUser[]; guests: number; guests_week: number }
export interface UserEdit { username?: string; status?: string; coins?: number; streak?: number; freezes?: number; note?: string }

/** SPEC §34 everything the admin page needs: the people, and the levers. Every call is checked on the server. */
export function useAdmin() {
  const [data, setData] = useState<AdminData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    let cancelled = false
    void supabase.rpc('admin_users').then(({ data, error }) => {
      if (cancelled) return
      setError(error?.message ?? null)
      if (data) setData(data as AdminData)
    })
    return () => {
      cancelled = true
    }
  }, [tick])

  const run = useCallback(async (fn: string, args: Record<string, unknown>) => {
    const { data, error } = await supabase.rpc(fn, args)
    reload()
    window.dispatchEvent(new Event(PENDING_EVENT))
    return { data, error: error?.message ?? null }
  }, [reload])

  const setAccess = useCallback((id: string, access: Access) => run('admin_set_access', { p_user: id, p_access: access }), [run])
  const update = useCallback((id: string, e: UserEdit) => run('admin_update_user', {
    p_user: id, p_username: e.username ?? null, p_status: e.status ?? null, p_coins: e.coins ?? null,
    p_streak: e.streak ?? null, p_freezes: e.freezes ?? null, p_note: e.note ?? null,
  }), [run])
  const adjustMp = useCallback((id: string, delta: number, note: string) => run('admin_adjust_mp', { p_user: id, p_delta: delta, p_note: note }), [run])
  const remove = useCallback((id: string, confirm: string) => run('admin_delete_user', { p_user: id, p_confirm: confirm }), [run])

  return { data, error, reload, run, setAccess, update, adjustMp, remove }
}
export type Admin = ReturnType<typeof useAdmin>

/** The navbar badge: people waiting at the gate (always 0 unless you're the admin). */
export function usePendingCount() {
  const { profile } = useAuth()
  const [n, setN] = useState(0)
  const admin = !!profile?.is_admin
  useEffect(() => {
    if (!admin) return
    let cancelled = false
    const load = () => void supabase.rpc('admin_pending_count').then(({ data }) => !cancelled && setN((data as number) ?? 0))
    load()
    const t = setInterval(load, 60_000)
    window.addEventListener(PENDING_EVENT, load)
    return () => {
      cancelled = true
      clearInterval(t)
      window.removeEventListener(PENDING_EVENT, load)
    }
  }, [admin])
  return admin ? n : 0
}
