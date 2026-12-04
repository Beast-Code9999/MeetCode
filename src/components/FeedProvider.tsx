import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { FeedContext } from '../lib/contexts'
import type { FeedEvent } from '../lib/feed'
import { tierByName } from '../lib/ranking'
import { supabase } from '../lib/supabase'
import { uniqueTopic } from '../lib/realtime'
import { useAuth } from '../hooks/useAuth'
import { useGuest } from '../hooks/useCtx'
import { useToasts } from '../hooks/useToasts'

type Reactions = Map<number, Map<string, string>>

/** Live feed (SPEC §11.1) + broadcast toasts for other players' rank-ups (§4). */
export function FeedProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const { push } = useToasts()
  const { isGuest, openSignup } = useGuest()
  const uid = session?.user.id
  const [events, setEvents] = useState<FeedEvent[]>([])
  const [reactions, setReactions] = useState<Reactions>(new Map())

  useEffect(() => {
    if (!uid) return
    let cancelled = false
    supabase.from('feed_events').select('*').order('created_at', { ascending: false }).limit(60).then(({ data }) => {
      if (cancelled || !data) return
      const list = data as FeedEvent[]
      setEvents(list)
      const ids = list.map((e) => e.id)
      if (ids.length)
        supabase.from('feed_reactions').select('event_id, user_id, emoji').in('event_id', ids).then(({ data: rx }) => {
          if (cancelled || !rx) return
          const m: Reactions = new Map()
          for (const r of rx) {
            if (!m.has(r.event_id)) m.set(r.event_id, new Map())
            m.get(r.event_id)!.set(r.user_id, r.emoji)
          }
          setReactions(m)
        })
    })

    const channel = supabase
      .channel(uniqueTopic('feed'))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'feed_events' }, (payload) => {
        const e = payload.new as FeedEvent
        setEvents((list) => [e, ...list].slice(0, 100))
        if (e.type === 'rank_up' && e.actor !== uid) {
          const tier = tierByName(String(e.payload.tier))
          push({ tone: 'celebrate', emoji: tier?.emoji ?? '🎉', title: `${String(e.payload.actor_name)} ranked up!`, body: `Now ${String(e.payload.tier)}` })
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'feed_reactions' }, (payload) => {
        setReactions((prev) => {
          const m = new Map(prev)
          if (payload.eventType === 'DELETE') {
            const old = payload.old as { event_id?: number; user_id?: string }
            if (old.event_id && old.user_id) {
              const inner = new Map(m.get(old.event_id) ?? [])
              inner.delete(old.user_id)
              m.set(old.event_id, inner)
            }
          } else {
            const r = payload.new as { event_id: number; user_id: string; emoji: string }
            const inner = new Map(m.get(r.event_id) ?? [])
            inner.set(r.user_id, r.emoji)
            m.set(r.event_id, inner)
          }
          return m
        })
      })
      .subscribe()
    return () => {
      cancelled = true
      void supabase.removeChannel(channel)
    }
  }, [uid, push])

  const react = useCallback(
    async (eventId: number, emoji: string) => {
      if (!uid) return
      if (isGuest) return openSignup('react to the feed')
      const mine = reactions.get(eventId)?.get(uid)
      // optimistic update
      setReactions((prev) => {
        const m = new Map(prev)
        const inner = new Map(m.get(eventId) ?? [])
        if (mine === emoji) inner.delete(uid)
        else inner.set(uid, emoji)
        m.set(eventId, inner)
        return m
      })
      if (mine === emoji) await supabase.from('feed_reactions').delete().eq('event_id', eventId).eq('user_id', uid)
      // only `emoji` is updatable (column grant), so switch reactions with UPDATE, not upsert
      else if (mine) await supabase.from('feed_reactions').update({ emoji }).eq('event_id', eventId).eq('user_id', uid)
      else await supabase.from('feed_reactions').insert({ event_id: eventId, user_id: uid, emoji })
    },
    [uid, reactions, isGuest, openSignup],
  )

  const value = useMemo(() => ({ events, reactions, react }), [events, reactions, react])
  return <FeedContext.Provider value={value}>{children}</FeedContext.Provider>
}
