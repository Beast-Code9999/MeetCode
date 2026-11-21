import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { describeFeed, FEED_REACTIONS, timeAgo } from '../lib/feed'
import { frame, PANEL_DARK } from '../lib/frame'
import { useAuth } from '../hooks/useAuth'
import { useCommentCounts } from '../hooks/useComments'
import { useFeed } from '../hooks/useCtx'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { useNow } from '../hooks/useNow'
import { useSocial } from '../hooks/useSocial'
import { Avatar } from './Avatar'
import { CommentThread } from './CommentThread'
import { Empty } from './ui'

const HYPEABLE = new Set(['rank_up', 'first_blood', 'crown_steal', 'duel_result', 'streak_milestone', 'badge', 'quest_complete', 'prestige', 'bounty_claimed', 'clean_coder', 'battle_royale_result'])

/** SPEC §11.1 live feed: one reaction per player per post, threads, and hype for achievements. */
export function LiveFeed({ limit = 30 }: { limit?: number }) {
  const { events, reactions, react } = useFeed()
  const { profile } = useAuth()
  const { byId } = useLeaderboard()
  const { hype } = useSocial()
  const now = useNow(30_000)
  const [open, setOpen] = useState<number | null>(null)
  const shown = events.slice(0, limit)
  const counts = useCommentCounts('feed', shown.map((e) => String(e.id)), open ?? 0)
  if (!events.length) return <Empty>Quiet in the swamp. Go make some noise.</Empty>
  return (
    <ul className="space-y-2">
      <AnimatePresence initial={false}>
        {shown.map((e) => {
          const d = describeFeed(e)
          const actor = e.actor ? byId.get(e.actor) : undefined
          const rx = reactions.get(e.id)
          const rc = new Map<string, number>()
          rx?.forEach((emoji) => rc.set(emoji, (rc.get(emoji) ?? 0) + 1))
          const mine = profile ? rx?.get(profile.id) : undefined
          const nComments = counts[String(e.id)] ?? 0
          return (
            <motion.li
              key={e.id}
              layout
              initial={{ opacity: 0, y: -14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              className="group p-2"
              style={frame(d.shame ? { edge: '#4a1a1c', fill: '#1f1214', light: '#2a171a', dark: '#180e10' } : PANEL_DARK, 2)}
            >
              <div className="flex gap-2">
                {actor ? <Avatar user={actor} size={30} /> : <span className="w-[30px] text-center text-xl">{d.emoji}</span>}
                <p className="min-w-0 flex-1 text-sm leading-snug text-zinc-100">
                  <span className="mr-1">{d.emoji}</span>
                  {d.text}
                </p>
                <span className="shrink-0 font-ui text-[11px] text-zinc-500">{timeAgo(e.created_at, now)}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1 pl-9">
                {FEED_REACTIONS.map((emoji) => {
                  const n = rc.get(emoji) ?? 0
                  const active = mine === emoji
                  return (
                    <button
                      key={emoji}
                      onClick={() => void react(e.id, emoji)}
                      className={`px-1 text-xs transition ${active ? 'bg-amber-400/25 ring-1 ring-amber-400/60' : n ? 'bg-zinc-800' : 'opacity-0 group-hover:opacity-60 hover:!opacity-100 focus:opacity-100'}`}
                      aria-label={`React ${emoji}`}
                    >
                      {emoji}
                      {n > 0 && <span className="ml-0.5 tabular-nums">{n}</span>}
                    </button>
                  )
                })}
                <button onClick={() => setOpen(open === e.id ? null : e.id)} className={`ml-1 font-ui text-[11px] ${nComments ? 'text-billabong-300' : 'text-zinc-500 opacity-0 group-hover:opacity-100'} hover:text-white`}>
                  💬 {nComments || 'reply'}
                </button>
                {HYPEABLE.has(e.type) && actor && actor.id !== profile?.id && (
                  <button onClick={() => void hype(actor.id, actor.username, e.type.replace('_', ' '))} className="ml-auto font-ui text-[11px] text-hibiscus-300 opacity-0 group-hover:opacity-100 hover:text-hibiscus-300 focus:opacity-100">
                    🙌 hype {actor.username}
                  </button>
                )}
              </div>
              {open === e.id && (
                <div className="mt-2 pl-9">
                  <CommentThread type="feed" target={String(e.id)} placeholder="Trash talk or congrats…" emptyText="Start the thread 👇" />
                </div>
              )}
            </motion.li>
          )
        })}
      </AnimatePresence>
    </ul>
  )
}
