import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { problemTitle } from '../lib/problems'
import { retroFrame } from '../lib/frame'
import { useBounties } from '../hooks/useBounties'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { formatDuration, useNow } from '../hooks/useNow'
import { Avatar } from './Avatar'
import { Empty } from './ui'

const PARCHMENT = { edge: '#4a2f12', fill: '#e9d3a6', light: '#f6e6c4', dark: '#c9ab76' }

/** SPEC §9 bounty board — as WANTED posters. */
export function BountyBoard() {
  const { bounties } = useBounties()
  const { byId } = useLeaderboard()
  const now = useNow(1000)
  const live = bounties.filter((b) => new Date(b.expires_at).getTime() > now)
  if (!live.length) return <Empty emoji="📜">No bounties posted. Put one on a problem that's beating you!</Empty>
  return (
    <div className="grid grid-cols-2 gap-2">
      {live.map((b, i) => (
        <motion.div key={b.id} initial={{ rotate: i % 2 ? 2 : -2, y: 10, opacity: 0 }} animate={{ rotate: i % 2 ? 1.5 : -1.5, y: 0, opacity: 1 }} whileHover={{ rotate: 0, scale: 1.04 }}>
          <Link to={`/problem/${b.problem_id}`} className="block p-2 text-center text-[#3a2410]" style={retroFrame(PARCHMENT, 2, '#050b07')}>
            <p className="font-arcade text-xs tracking-widest">WANTED</p>
            <p className="mt-1 line-clamp-2 font-ui text-sm leading-tight font-bold">{problemTitle(b.problem_id)}</p>
            <p className="mt-1 font-arcade text-sm text-[#a5280b]">{b.stake + b.house_bonus} MP</p>
            <p className="font-ui text-[10px] uppercase">reward</p>
            <div className="mt-1 flex items-center justify-center gap-1">
              <Avatar user={byId.get(b.poster)} size={20} />
              <span className="truncate font-ui text-[11px]">{byId.get(b.poster)?.username ?? '…'}</span>
            </div>
            <p className="mt-0.5 font-ui text-[11px] tabular-nums">⏳ {formatDuration(new Date(b.expires_at).getTime() - now)}</p>
          </Link>
        </motion.div>
      ))}
    </div>
  )
}
