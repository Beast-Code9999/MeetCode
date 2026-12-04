import { useCallback, useEffect, useState } from 'react'
import { uniqueTopic } from '../lib/realtime'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import { useGuest } from './useCtx'
import { useToasts } from './useToasts'

import type { ChatMessage } from '../lib/chat'
export type { ChatMessage }

type Reactions = Map<number, Map<string, string>>

/** A live chat room (Swamp Chat, Meet rooms, duel trash talk, arena). */
export function useChat(room: string, limit = 80) {
  const { profile } = useAuth()
  const { push } = useToasts()
  const { isGuest, openSignup } = useGuest()
  const uid = profile?.id
  const [messages, setMessages] = useState<ChatMessage[] | null>(null)
  const [reactions, setReactions] = useState<Reactions>(new Map())

  useEffect(() => {
    if (!uid) return
    let cancelled = false
    supabase.from('chat_messages').select('*').eq('room', room).order('id', { ascending: false }).limit(limit).then(({ data }) => {
      if (cancelled || !data) return
      const list = (data as ChatMessage[]).reverse()
      setMessages(list)
      if (list.length)
        supabase.from('chat_reactions').select('message_id, user_id, emoji').in('message_id', list.map((m) => m.id)).then(({ data: rx }) => {
          if (cancelled || !rx) return
          const m: Reactions = new Map()
          for (const r of rx) {
            if (!m.has(r.message_id)) m.set(r.message_id, new Map())
            m.get(r.message_id)!.set(r.user_id, r.emoji)
          }
          setReactions(m)
        })
    })
    const ch = supabase
      .channel(uniqueTopic(`chat:${room}`))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `room=eq.${room}` }, (p) => {
        setMessages((ms) => [...(ms ?? []), { ...(p.new as ChatMessage), arrived: Date.now() }].slice(-limit * 2))
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `room=eq.${room}` }, (p) => {
        const m = p.new as ChatMessage
        setMessages((ms) => (ms ?? []).map((x) => (x.id === m.id ? { ...m, arrived: x.arrived } : x)))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_reactions' }, (p) => {
        setReactions((prev) => {
          const next = new Map(prev)
          if (p.eventType === 'DELETE') {
            const o = p.old as { message_id?: number; user_id?: string }
            if (o.message_id && o.user_id) {
              const inner = new Map(next.get(o.message_id) ?? [])
              inner.delete(o.user_id)
              next.set(o.message_id, inner)
            }
          } else {
            const r = p.new as { message_id: number; user_id: string; emoji: string }
            const inner = new Map(next.get(r.message_id) ?? [])
            inner.set(r.user_id, r.emoji)
            next.set(r.message_id, inner)
          }
          return next
        })
      })
      .subscribe()
    return () => {
      cancelled = true
      void supabase.removeChannel(ch)
    }
  }, [room, uid, limit])

  /** resolves to the new message id, or null if it wasn't sent */
  const send = useCallback(
    async (body: string | null, sticker: string | null = null, replyTo: number | null = null): Promise<number | null> => {
      if (isGuest) {
        openSignup('chat with the swamp')
        return null
      }
      const { data, error } = await supabase.rpc('send_chat', { p_room: room, p_body: body, p_sticker: sticker, p_reply_to: replyTo })
      if (error) push({ tone: 'error', croc: 'wow', title: 'Message not sent', body: error.message })
      return error ? null : (data as number)
    },
    [room, push, isGuest, openSignup],
  )

  const react = useCallback(
    async (messageId: number, emoji: string) => {
      if (!uid) return
      if (isGuest) return openSignup('react to messages')
      const mine = reactions.get(messageId)?.get(uid)
      if (mine === emoji) await supabase.from('chat_reactions').delete().eq('message_id', messageId).eq('user_id', uid)
      // only `emoji` is updatable (column grant), so switch reactions with UPDATE, not upsert
      else if (mine) await supabase.from('chat_reactions').update({ emoji }).eq('message_id', messageId).eq('user_id', uid)
      else await supabase.from('chat_reactions').insert({ message_id: messageId, user_id: uid, emoji })
    },
    [uid, reactions, isGuest, openSignup],
  )

  const remove = useCallback(async (id: number) => {
    await supabase.rpc('delete_chat', { p_id: id })
  }, [])

  return { room, messages, reactions, send, react, remove }
}

export type ChatRoom = ReturnType<typeof useChat>
