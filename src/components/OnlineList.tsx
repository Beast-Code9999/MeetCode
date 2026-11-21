import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import { usePresence } from '../hooks/useCtx'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { problemTitle } from '../lib/problems'
import { Avatar } from './Avatar'
import { SocialActions } from './SocialActions'

/** "🟢 Kevin is on Two Sum" (SPEC §20.3) — tap someone for hype / nudge / cheer / duel. */
export function OnlineList() {
  const { online } = usePresence()
  const { profile } = useAuth()
  const { byId } = useLeaderboard()
  const [open, setOpen] = useState<string | null>(null)
  const others = online.filter((o) => o.user_id !== profile?.id)
  if (!others.length) return <p className="text-sm text-zinc-400">Just you and the mozzies right now. 🦟</p>
  return (
    <ul className="space-y-1.5">
      {others.map((p) => {
        const u = byId.get(p.user_id)
        return (
          <li key={p.user_id}>
            <button onClick={() => setOpen(open === p.user_id ? null : p.user_id)} className="flex w-full items-center gap-2 text-left">
              <span className="relative">
                <Avatar user={u ?? { username: p.username }} size={30} />
                <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 bg-croc-400 ring-2 ring-zinc-900" />
              </span>
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-ui font-bold">{p.username}</span>{' '}
                <span className="text-zinc-400">
                  {p.room ? '🎉 in a Meet room' : p.activity ? p.activity : p.problem_id ? <>is on <span className="text-zinc-200">{problemTitle(p.problem_id)}</span></> : 'is lurking'}
                </span>
              </span>
            </button>
            {open === p.user_id && u && (
              <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mt-1.5 ml-9 space-y-1.5">
                <SocialActions user={u} />
                {p.room && <Link to={`/meet/${p.room}`} className="block font-ui text-xs text-amber-300 hover:underline">→ join their Meet room</Link>}
                {p.problem_id && <Link to={`/problem/${p.problem_id}`} className="block font-ui text-xs text-billabong-300 hover:underline">→ open {problemTitle(p.problem_id)}</Link>}
              </motion.div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
