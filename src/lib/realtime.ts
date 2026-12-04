import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'

type ChannelOpts = Parameters<typeof supabase.channel>[1]

/**
 * realtime-js returns an EXISTING channel when the topic matches — including one that is still
 * being torn down (React StrictMode remounts, quick navigation), which leaves the new subscriber
 * with a dead channel. Use:
 *  - uniqueTopic() for postgres_changes-only channels (the topic name is irrelevant there);
 *  - joinChannel() for shared broadcast/presence topics (duel:{id}, arena:{id}, presence:online):
 *    it waits for any stale same-topic channel to be removed before joining.
 */
export const uniqueTopic = (name: string) => `${name}:${Math.random().toString(36).slice(2, 10)}`

export function joinChannel(topic: string, opts: ChannelOpts, setup: (ch: RealtimeChannel) => void): () => void {
  let ch: RealtimeChannel | null = null
  let cancelled = false
  const start = () => {
    if (cancelled) return
    // SPEC §34 every broadcast/presence topic is a private channel: the server only lets members in
    ch = supabase.channel(topic, { ...opts, config: { ...opts?.config, private: true } })
    setup(ch)
  }
  const stale = supabase.getChannels().find((c) => c.topic === `realtime:${topic}`)
  if (stale) void supabase.removeChannel(stale).then(start)
  else start()
  return () => {
    cancelled = true
    if (ch) void supabase.removeChannel(ch)
  }
}
