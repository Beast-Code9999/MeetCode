import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { frame, PANEL_DARK } from '../../lib/frame'
import { closestPair, duelRecord, topicCoverage, type Racer } from '../../lib/stats'
import { supabase } from '../../lib/supabase'
import type { LeaderRow } from '../../lib/types'
import { Avatar } from '../Avatar'
import { Arcade, PixelButton } from '../pixel/kit'

interface H2H { a_wins: number; b_wins: number; draws: number; mp_gap: number; a_first: number; b_first: number }
const EMPTY = new Set<string>()
type DuelRow = { challenger: string; opponent: string; winner: string | null; status: string }

/** SPEC §30 ⚔️ Rivalries: the closest race, your nemesis and favourite victim, and a head-to-head with anyone. */
export function Rivalries({ racers, byId, meId, solvesBy }: { racers: Racer[]; byId: Map<string, LeaderRow>; meId?: string; solvesBy: Map<string, Set<string>> }) {
  const [duels, setDuels] = useState<DuelRow[]>([])
  const friends = useMemo(() => racers.filter((r) => r.id !== meId).sort((a, b) => b.mp - a.mp), [racers, meId])
  const [pick, setPick] = useState<string | null>(null)
  const other = pick ?? friends.find((f) => f.mp >= (byId.get(meId ?? '')?.mp ?? 0))?.id ?? friends[0]?.id ?? null
  const [h2h, setH2h] = useState<{ id: string; h: H2H } | null>(null)

  useEffect(() => {
    if (!meId) return
    let cancelled = false
    supabase.from('duels').select('challenger, opponent, winner, status').eq('status', 'finished').then(({ data }) => !cancelled && setDuels((data ?? []) as DuelRow[]))
    return () => {
      cancelled = true
    }
  }, [meId])
  useEffect(() => {
    if (!meId || !other) return
    let cancelled = false
    supabase.rpc('get_h2h', { p_a: meId, p_b: other }).then(({ data }) => !cancelled && data && setH2h({ id: other, h: data as H2H }))
    return () => {
      cancelled = true
    }
  }, [meId, other])

  const close = closestPair(racers)
  const { nemesis, victim } = meId ? duelRecord(meId, duels) : { nemesis: null, victim: null }
  const o = other ? byId.get(other) : undefined
  const mine = solvesBy.get(meId ?? '') ?? EMPTY
  const theirs = solvesBy.get(other ?? '') ?? EMPTY
  const onlyMe = [...mine].filter((p) => !theirs.has(p)).length
  const onlyThem = [...theirs].filter((p) => !mine.has(p)).length
  // the topic where they're furthest ahead of you (and vice versa): a concrete thing to go and practise
  const edge = useMemo(() => {
    const a = topicCoverage(mine), b = topicCoverage(theirs)
    const diffs = a.map((t, i) => ({ t, me: t.done, them: b[i].done, d: b[i].done - t.done }))
    const theirsBest = diffs.reduce((m, x) => (x.d > m.d ? x : m), diffs[0])
    const mineBest = diffs.reduce((m, x) => (x.d < m.d ? x : m), diffs[0])
    return { theirs: theirsBest?.d > 0 ? theirsBest : null, mine: mineBest?.d < 0 ? mineBest : null }
  }, [mine, theirs])
  const h = h2h?.id === other ? h2h.h : null
  const nm = (id: string) => (id === meId ? 'You' : (byId.get(id)?.username ?? '?'))

  return (
    <div className="space-y-3">
      {close && (
        <div className="flex items-center gap-2 rounded-xl bg-zinc-950/60 px-3 py-2">
          <span className="text-xl" aria-hidden>👀</span>
          <p className="min-w-0 flex-1 font-ui text-sm text-zinc-200">
            Closest race: <b className="text-zinc-50">{nm(close[0].id)}</b> vs <b className="text-zinc-50">{nm(close[1].id)}</b>, {close[2] === 0 ? <b className="text-amber-300">dead level!</b> : <><b className="text-amber-300">{close[2]} MP</b> apart</>}
          </p>
        </div>
      )}
      {(nemesis || victim) && (
        <div className="grid grid-cols-2 gap-2">
          {nemesis && (
            <Link to={`/profile/${byId.get(nemesis.id)?.username}`} className="flex items-center gap-2 p-2 hover:brightness-125" style={frame({ edge: '#4a1a1c', fill: '#24151a', light: '#2e1a20' }, 2)}>
              <Avatar user={byId.get(nemesis.id)} size={34} pose="angry" />
              <span className="min-w-0"><span className="block font-ui text-[11px] font-black text-rose-300 uppercase">😈 Nemesis</span><span className="block truncate font-ui text-sm font-bold">{nm(nemesis.id)}</span><span className="block font-ui text-xs text-zinc-400">beat you {nemesis.l}× in duels</span></span>
            </Link>
          )}
          {victim && (
            <Link to={`/profile/${byId.get(victim.id)?.username}`} className="flex items-center gap-2 p-2 hover:brightness-125" style={frame(PANEL_DARK, 2)}>
              <Avatar user={byId.get(victim.id)} size={34} pose="sad" />
              <span className="min-w-0"><span className="block font-ui text-[11px] font-black text-croc-300 uppercase">🍖 Favourite snack</span><span className="block truncate font-ui text-sm font-bold">{nm(victim.id)}</span><span className="block font-ui text-xs text-zinc-400">you beat them {victim.w}×</span></span>
            </Link>
          )}
        </div>
      )}

      {friends.length > 0 && (
        <div>
          <p className="mb-1 font-ui text-xs font-bold text-zinc-400 uppercase">Head-to-head: pick a mate</p>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1" role="radiogroup" aria-label="Head-to-head opponent">
            {friends.map((f) => (
              <button key={f.id} role="radio" aria-checked={f.id === other} onClick={() => setPick(f.id)} title={f.username}
                className={`flex shrink-0 items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-0.5 font-ui text-xs font-bold ${f.id === other ? 'bg-amber-300 text-zinc-950' : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'}`}>
                <Avatar user={byId.get(f.id)} size={22} /> {f.username}
              </button>
            ))}
          </div>
          {o && (
            <div className="mt-2 p-3" style={frame(PANEL_DARK, 2)}>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
                <div><Arcade className="text-2xl text-croc-300">{h?.a_wins ?? '–'}</Arcade><p className="font-ui text-xs text-zinc-400">your duel wins</p></div>
                <p className="font-ui text-xs font-black text-zinc-500">VS</p>
                <div><Arcade className="text-2xl text-rose-300">{h?.b_wins ?? '–'}</Arcade><p className="font-ui text-xs text-zinc-400">{o.username}'s wins</p></div>
              </div>
              <ul className="mt-2 space-y-1 font-ui text-sm text-zinc-300">
                {h && <li>🏁 Solved it first: you <b className="text-zinc-100">{h.a_first}</b> – <b className="text-zinc-100">{h.b_first}</b> {o.username}</li>}
                <li>🧩 Only you have solved <b className="text-zinc-100">{onlyMe}</b> · only {o.username} has solved <b className="text-zinc-100">{onlyThem}</b></li>
                {edge.theirs && <li>📚 {o.username} is ahead on <b className="text-zinc-100">{edge.theirs.t.emoji} {edge.theirs.t.name}</b> ({edge.theirs.them} vs your {edge.theirs.me})</li>}
                {edge.mine && <li>💪 You lead on <b className="text-zinc-100">{edge.mine.t.emoji} {edge.mine.t.name}</b> ({edge.mine.me} vs {edge.mine.them})</li>}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <PixelButton size="sm" tone="billabong" icon="map" to={`/quest/${o.username}`}>Visit {o.username}'s map 👀</PixelButton>
                <PixelButton size="sm" tone="stone" icon="user" to={`/profile/${o.username}`}>Profile & duel</PixelButton>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
