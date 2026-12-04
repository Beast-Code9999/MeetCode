import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { AnimatePresence, motion } from 'framer-motion'
import { PresenceContext, type Cheer, type PresenceEntry } from '../lib/contexts'
import { frame } from '../lib/frame'
import { joinChannel } from '../lib/realtime'
import { isMemberProfile } from '../lib/types'
import { play } from '../lib/sfx'
import { useAuth } from '../hooks/useAuth'

let cheerId = 1

/**
 * `presence:online` — who's coding right now and on which problem (SPEC §20.3),
 * plus live cheers (§24): a broadcast emoji that floats up on a friend's screen.
 */
export function PresenceProvider({ children }: { children: ReactNode }) {
  const { profile, isGuest } = useAuth()
  const uid = profile?.id
  // SPEC §34 who's online is for members: guests and accounts at the gate never join the channel.
  const member = isMemberProfile(profile)
  const username = isGuest ? null : profile?.username
  const [online, setOnline] = useState<PresenceEntry[]>([])
  const [cheers, setCheers] = useState<Cheer[]>([])
  const channelRef = useRef<RealtimeChannel | null>(null)
  const activity = useRef<{ problem_id: string | null; activity: string | null; room: string | null }>({ problem_id: null, activity: null, room: null })
  const lastSent = useRef('')
  const lastCheer = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Debounced + de-duplicated: Realtime rate-limits presence updates per client.
  const flush = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const ch = channelRef.current
      if (!ch || !uid || !username) return
      const payload = { user_id: uid, username, ...activity.current }
      const key = JSON.stringify(payload)
      if (key === lastSent.current) return
      lastSent.current = key
      void ch.track(payload)
    }, 600)
  }, [uid, username])

  useEffect(() => {
    if (!uid || !member) return
    const leave = joinChannel('presence:online', { config: { presence: { key: uid }, broadcast: { self: false } } }, (ch) => {
      channelRef.current = ch
      lastSent.current = ''
      ch.on('presence', { event: 'sync' }, () => {
        const state = ch.presenceState<PresenceEntry>()
        setOnline(Object.values(state).map((metas) => metas[metas.length - 1]))
      })
        .on('broadcast', { event: 'cheer' }, ({ payload }) => {
          if (payload?.to !== uid) return
          const c: Cheer = { id: cheerId++, from: String(payload.from), emoji: String(payload.emoji).slice(0, 4) }
          setCheers((cs) => [...cs.slice(-12), c])
          play('hype', 0.35)
          setTimeout(() => setCheers((cs) => cs.filter((x) => x.id !== c.id)), 3200)
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') flush()
        })
    })
    return () => {
      clearTimeout(timer.current)
      channelRef.current = null
      leave()
    }
  }, [uid, member, username, flush])

  const setActivity = useCallback(
    (problemId: string | null, act: string | null = null, room: string | null = null) => {
      activity.current = { problem_id: problemId, activity: act, room }
      flush()
    },
    [flush],
  )

  const cheer = useCallback(
    (to: string, emoji: string) => {
      const now = Date.now()
      if (!username || now - lastCheer.current < 700) return // guests can't cheer; gentle client-side rate limit
      lastCheer.current = now
      void channelRef.current?.send({ type: 'broadcast', event: 'cheer', payload: { to, from: username, emoji } })
    },
    [username],
  )

  const value = useMemo(() => ({ online, setActivity, cheer, cheers }), [online, setActivity, cheer, cheers])
  return (
    <PresenceContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed right-6 bottom-24 z-[9500] h-0 w-40">
        <AnimatePresence>
          {cheers.map((c, i) => (
            <motion.div
              key={c.id}
              className="absolute right-0 flex items-center gap-2"
              style={{ right: (i % 4) * 26 }}
              initial={{ y: 0, opacity: 0, scale: 0.6 }}
              animate={{ y: -180, opacity: [0, 1, 1, 0], scale: 1.2 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 3, ease: 'easeOut' }}
            >
              <span className="text-4xl drop-shadow">{c.emoji}</span>
              <span className="px-1.5 font-ui text-xs font-bold text-zinc-950" style={frame({ edge: '#0b1a0f', fill: '#f2f8ec' }, 1.5)}>
                {c.from}
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </PresenceContext.Provider>
  )
}
