import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { frame, PANEL_DARK } from '../../lib/frame'
import type { Award } from '../../lib/stats'
import type { LeaderRow } from '../../lib/types'
import { Avatar } from '../Avatar'

const GOLD = { edge: '#6b4507', fill: '#3a2a0e', light: '#4d3812', dark: '#2e210b' }
const ICE = { edge: '#16424a', fill: '#11262d', light: '#173640', dark: '#0c1d22' }

/** SPEC §30 🏆 The awards for the window: one trophy card per award, winner's critter on top. */
export function Awards({ list, byId, meId, empty }: { list: Award[]; byId: Map<string, LeaderRow>; meId?: string; empty: string }) {
  const reduce = useReducedMotion()
  if (!list.length) return <p className="py-4 text-center font-ui text-sm text-zinc-400">{empty}</p>
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {list.map((a, i) => {
        const w = byId.get(a.winner)
        const me = a.winner === meId
        return (
          <motion.div key={a.id} initial={reduce ? false : { opacity: 0, y: 10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: i * 0.05 }}
            className={`relative flex flex-col items-center p-2.5 text-center ${me ? 'ring-2 ring-amber-300' : ''}`} style={frame(a.cheeky ? ICE : me ? GOLD : PANEL_DARK, 2)}>
            {me && <span className="absolute -top-2 right-2 rounded-full bg-amber-300 px-1.5 font-ui text-[10px] font-black text-zinc-950">YOU!</span>}
            <span className="text-2xl" aria-hidden>{a.emoji}</span>
            <p className={`font-ui text-xs font-black tracking-wide uppercase ${a.cheeky ? 'text-billabong-300' : 'text-amber-300'}`}>{a.title}</p>
            {w ? (
              <Link to={`/profile/${w.username}`} className="mt-1 flex items-center gap-1.5 hover:brightness-125">
                <Avatar user={w} size={26} pose={a.cheeky ? 'sleep' : 'happy'} />
                <span className="max-w-[7rem] truncate font-ui text-sm font-bold text-zinc-100">{me ? 'You' : w.username}</span>
              </Link>
            ) : <p className="mt-1 font-ui text-sm text-zinc-400">?</p>}
            <p className="mt-0.5 font-ui text-sm font-extrabold text-zinc-100 tabular-nums">{a.value}</p>
            <p className="text-[11px] leading-tight text-zinc-400">{a.blurb}</p>
          </motion.div>
        )
      })}
    </div>
  )
}
