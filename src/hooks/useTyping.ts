import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { joinChannel } from '../lib/realtime'
import { isMemberProfile } from '../lib/types'
import { useAuth } from './useAuth'

const SHOW_MS = 4000
const SEND_EVERY_MS = 2000

/** "Miguel is typing…": an ephemeral broadcast per room (nothing is stored). Guests are never announced. */
export function useTyping(room: string) {
  const { profile, isGuest } = useAuth()
  const uid = profile?.id
  const [typers, setTypers] = useState<Map<string, number>>(new Map())
  const ch = useRef<RealtimeChannel | null>(null)
  const lastSent = useRef(0)

  const member = isMemberProfile(profile)
  useEffect(() => {
    if (!uid || !member) return
    const timers = new Map<string, ReturnType<typeof setTimeout>>()
    const drop = (id: string) =>
      setTypers((m) => {
        if (!m.has(id)) return m
        const n = new Map(m)
        n.delete(id)
        return n
      })
    const leave = joinChannel(`typing:${room}`, { config: { broadcast: { self: false } } }, (c) => {
      ch.current = c
      c.on('broadcast', { event: 'typing' }, ({ payload }) => {
        const id = String(payload?.user_id ?? '')
        if (!id) return
        if (payload?.stop) return drop(id)
        setTypers((m) => new Map(m).set(id, Date.now()))
        clearTimeout(timers.get(id))
        timers.set(id, setTimeout(() => drop(id), SHOW_MS))
      }).subscribe()
    })
    return () => {
      timers.forEach((t) => clearTimeout(t))
      ch.current = null
      leave()
    }
  }, [room, uid, member])

  /** call on every keystroke; throttled */
  const ping = useCallback(() => {
    const now = Date.now()
    if (!uid || isGuest || now - lastSent.current < SEND_EVERY_MS) return
    lastSent.current = now
    void ch.current?.send({ type: 'broadcast', event: 'typing', payload: { user_id: uid } })
  }, [uid, isGuest])

  /** call after sending, so the dots vanish straight away */
  const stop = useCallback(() => {
    if (!uid || isGuest) return
    lastSent.current = 0
    void ch.current?.send({ type: 'broadcast', event: 'typing', payload: { user_id: uid, stop: true } })
  }, [uid, isGuest])

  return { typers: [...typers.keys()], ping, stop }
}

export type Typing = ReturnType<typeof useTyping>
