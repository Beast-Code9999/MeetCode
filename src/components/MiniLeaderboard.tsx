import { Link } from 'react-router-dom'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { frame, PANEL_DARK } from '../lib/frame'
import type { LeaderRow } from '../lib/types'
import { Avatar } from './Avatar'
import { TierBadge } from './TierBadge'

const MEDAL = ['🥇', '🥈', '🥉']

function Row({ r, rank, me }: { r: LeaderRow; rank: number; me: boolean }) {
  return (
    <Link to={`/profile/${r.username}`} className={`flex items-center gap-2 rounded-xl px-2 py-1.5 transition hover:brightness-125 ${me ? 'ring-2 ring-amber-300/70' : ''}`} style={frame(PANEL_DARK, 2)}>
      <span className="w-6 text-center font-ui text-sm font-black text-zinc-300 tabular-nums">{MEDAL[rank - 1] ?? rank}</span>
      <Avatar user={r} size={30} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-ui text-sm font-bold">{r.username}</span>
        <TierBadge mp={r.mp} />
      </span>
      <span className="font-ui text-sm font-bold text-amber-300 tabular-nums">{r.mp}</span>
    </Link>
  )
}

/** SPEC §28: the leaderboard as a side panel on the quest dashboard (top 5 + you). */
export function MiniLeaderboard({ meId }: { meId?: string }) {
  const { rows, loading } = useLeaderboard()
  const board = [...rows].sort((a, b) => b.mp - a.mp)
  const myIdx = board.findIndex((r) => r.id === meId)
  if (loading) return <p className="font-ui text-sm text-zinc-400">Counting critters…</p>
  return (
    <div className="space-y-1.5">
      {board.slice(0, 5).map((r, i) => <Row key={r.id} r={r} rank={i + 1} me={r.id === meId} />)}
      {myIdx >= 5 && (
        <>
          <p className="text-center font-ui text-xs text-zinc-500">⋯</p>
          <Row r={board[myIdx]} rank={myIdx + 1} me />
        </>
      )}
      {board.length === 0 && <p className="font-ui text-sm text-zinc-400">Nobody on the board yet. Squash a Bug and be first!</p>}
      <Link to="/leaderboard" className="block pt-1 text-center font-ui text-xs font-bold text-amber-300 hover:underline">Full leaderboard, duels & feed →</Link>
    </div>
  )
}
