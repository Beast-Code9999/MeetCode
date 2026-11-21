import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { formatDuration, useNow } from '../hooks/useNow'
import { useToasts } from '../hooks/useToasts'
import { supabase } from '../lib/supabase'
import { uniqueTopic } from '../lib/realtime'
import { Card, Empty, Spinner } from '../components/ui'
import { btn, input } from '../components/styles'

export interface ArenaRow {
  id: string
  host: string
  scheduled_at: string
  status: 'scheduled' | 'active' | 'finished' | 'cancelled'
  round: number
  pot: number
  round_problem_id: string | null
  round_started_at: string | null
  round_ends_at: string | null
  winners: string[] | null
  arena_players: { user_id: string; eliminated_round: number | null }[]
}

const pad = (n: number) => String(n).padStart(2, '0')
const localInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`

/** SPEC §16 Battle Royale: schedule (min 3 players), join, watch. */
export default function ArenaList() {
  const { profile } = useAuth()
  const { byId } = useLeaderboard()
  const { push } = useToasts()
  const navigate = useNavigate()
  const now = useNow(1000)
  const [arenas, setArenas] = useState<ArenaRow[] | null>(null)
  const [when, setWhen] = useState(() => localInput(new Date(Date.now() + 30 * 60_000)))
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    supabase.from('arenas').select('*, arena_players(user_id, eliminated_round)').order('scheduled_at', { ascending: false }).limit(30).then(({ data }) => {
      if (!cancelled && data) setArenas(data as ArenaRow[])
    })
    return () => {
      cancelled = true
    }
  }, [version])
  useEffect(() => {
    const ch = supabase.channel(uniqueTopic('arena-list'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'arenas' }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'arena_players' }, reload)
      .subscribe()
    return () => {
      void supabase.removeChannel(ch)
    }
  }, [reload])

  const schedule = async () => {
    const { data, error } = await supabase.rpc('schedule_arena', { p_at: new Date(when).toISOString() })
    if (error) return push({ tone: 'error', emoji: '🏟️', title: 'Arena', body: error.message })
    navigate(`/arena/${data as string}`)
  }
  const toggle = async (a: ArenaRow, joined: boolean) => {
    const { error } = await supabase.rpc(joined ? 'leave_arena' : 'join_arena', { p_arena: a.id })
    if (error) push({ tone: 'error', emoji: '🏟️', title: 'Arena', body: error.message })
    reload()
  }

  const upcoming = arenas?.filter((a) => a.status === 'scheduled' || a.status === 'active') ?? []
  const past = arenas?.filter((a) => a.status === 'finished' || a.status === 'cancelled') ?? []

  return (
    <main className="mx-auto max-w-4xl space-y-4 p-4">
      <h1 className="font-display text-3xl">🏟️ Battle Royale</h1>
      <p className="text-sm text-zinc-400">
        3 rounds: Easy (10 min) → Medium (15) → Hard (20). Don't solve in time and you're out; if everyone solves, the slowest 25% go. Entry 25 MP, the house adds 50%, survivors split the pot.
      </p>
      <Card title="📅 Schedule one">
        <div className="flex flex-wrap gap-2">
          <input type="datetime-local" className={`${input} max-w-xs`} value={when} onChange={(e) => setWhen(e.target.value)} />
          <button className={btn.primary} onClick={() => void schedule()}>Schedule</button>
        </div>
      </Card>
      <Card title="Upcoming & live">
        {!arenas ? <Spinner /> : upcoming.length === 0 ? <Empty emoji="🏟️">No events scheduled. Start one!</Empty> : (
          <ul className="space-y-2">
            {upcoming.map((a) => {
              const joined = a.arena_players.some((p) => p.user_id === profile?.id)
              const t = new Date(a.scheduled_at).getTime()
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-zinc-950 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{a.status === 'active' ? `🔴 LIVE · Round ${a.round}/3` : `Starts in ${formatDuration(t - now)}`}</p>
                    <p className="text-xs text-zinc-400">
                      Hosted by {byId.get(a.host)?.username ?? '…'} · {a.arena_players.length} player{a.arena_players.length === 1 ? '' : 's'} · {new Date(a.scheduled_at).toLocaleString()}
                    </p>
                  </div>
                  {a.status === 'scheduled' && (
                    <button className={joined ? btn.secondary : btn.primary} onClick={() => void toggle(a, joined)}>{joined ? 'Leave' : 'Join (25 MP)'}</button>
                  )}
                  <Link className={btn.secondary} to={`/arena/${a.id}`}>{a.status === 'active' ? (joined ? 'Enter' : 'Watch') : 'Lobby'}</Link>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      <Card title="Results">
        {past.length === 0 ? <Empty emoji="📜">No finished events yet.</Empty> : (
          <ul className="space-y-1 text-sm">
            {past.map((a) => (
              <li key={a.id}>
                <Link to={`/arena/${a.id}`} className="flex justify-between rounded-lg px-2 py-1.5 hover:bg-zinc-800">
                  <span>{new Date(a.scheduled_at).toLocaleDateString()} · {a.arena_players.length} players</span>
                  <span className="text-zinc-400">
                    {a.status === 'cancelled' ? 'cancelled' : `🏆 ${(a.winners ?? []).map((w) => byId.get(w)?.username ?? '?').join(', ')} · ${a.pot} MP`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
  )
}
