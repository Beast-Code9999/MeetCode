import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { frame, PANEL_DARK } from '../lib/frame'
import type { LeaderRow } from '../lib/types'
import { usePresence } from '../hooks/useCtx'
import { Avatar } from './Avatar'
import { PlayerName } from './PlayerName'
import { SocialActions } from './SocialActions'
import { TierBadge } from './TierBadge'

interface Props {
  rows: LeaderRow[]
  score: (r: LeaderRow) => number
  unit: string
  meId?: string
  /** Rank changes since the previous render, keyed by user id (positive = moved up). */
  moves: Record<string, number>
}

function Row({ r, rank, score, unit, me, move, online }: { r: LeaderRow; rank: number; score: number; unit: string; me: boolean; move?: number; online: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="px-2 py-1.5" style={me ? frame({ edge: '#6b4507', fill: '#2a2108', light: '#3d300c', dark: '#211a06' }, 2) : frame(PANEL_DARK, 2)}>
      <div className="flex items-center gap-2.5">
        <span className={`w-7 text-right font-ui text-sm font-black tabular-nums ${rank <= 3 ? 'text-amber-300' : 'text-zinc-500'}`}>{rank}</span>
        <button onClick={() => setOpen((o) => !o)} className="relative" aria-label={`Actions for ${r.username}`}>
          <Avatar user={r} size={38} />
          {online && <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 bg-croc-400 ring-2 ring-zinc-900" title="online" />}
        </button>
        <div className="flex min-w-0 flex-1 flex-col">
          <PlayerName username={r.username} prestige={r.prestige} equipped={r.equipped} />
          <span className="flex min-w-0 items-center gap-2">
            <TierBadge mp={r.mp} size="sm" />
            {r.title ? <span className="truncate text-xs text-amber-300/80">{r.title}</span> : r.status && <span className="truncate text-xs text-zinc-400 italic">“{r.status}”</span>}
          </span>
        </div>
        <AnimatePresence>
          {move ? (
            <motion.span key={`${move}`} initial={{ opacity: 0, y: move > 0 ? 8 : -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`font-ui text-xs font-bold ${move > 0 ? 'text-croc-400' : 'text-rose-400'}`}>
              {move > 0 ? `▲${move}` : `▼${-move}`}
            </motion.span>
          ) : null}
        </AnimatePresence>
        <span className="font-ui text-lg font-bold text-amber-300 tabular-nums">
          {score}
          <span className="ml-1 text-xs text-zinc-400">{unit}</span>
        </span>
      </div>
      {open && !me && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-2 pl-[4.5rem]">
          <SocialActions user={r} />
        </motion.div>
      )}
    </div>
  )
}

export function LeaderboardTable({ rows, score, unit, meId, moves }: Props) {
  const { online } = usePresence()
  const onlineIds = new Set(online.map((o) => o.user_id))
  const containerRef = useRef<HTMLDivElement>(null)
  const meRef = useRef<HTMLDivElement>(null)
  const [meVisible, setMeVisible] = useState(true)
  const meIndex = rows.findIndex((r) => r.id === meId)

  // Pin "your row" at the bottom when it is scrolled out of view (SPEC §19.1).
  useEffect(() => {
    const el = meRef.current
    if (!el || !containerRef.current) return
    const io = new IntersectionObserver(([entry]) => setMeVisible(entry.isIntersecting), { root: containerRef.current, threshold: 0.9 })
    io.observe(el)
    return () => io.disconnect()
  }, [meIndex])

  if (rows.length === 0) return <p className="p-6 text-center text-sm text-zinc-400">Nobody in the billabong yet. Go solve something!</p>

  return (
    <div ref={containerRef} className="relative max-h-[32rem] overflow-y-auto pr-1">
      <div className="flex flex-col gap-1.5">
        {rows.map((r, i) => (
          <motion.div key={r.id} layout transition={{ type: 'spring', stiffness: 500, damping: 40 }} ref={r.id === meId ? meRef : undefined}>
            <Row r={r} rank={i + 1} score={score(r)} unit={unit} me={r.id === meId} move={moves[r.id]} online={onlineIds.has(r.id)} />
          </motion.div>
        ))}
      </div>
      {meIndex >= 0 && !meVisible && (
        <div className="sticky bottom-0 mt-1.5 bg-zinc-900 pt-1">
          <Row r={rows[meIndex]} rank={meIndex + 1} score={score(rows[meIndex])} unit={unit} me move={moves[rows[meIndex].id]} online />
        </div>
      )}
    </div>
  )
}
