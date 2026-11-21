import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { useToasts } from '../hooks/useToasts'
import { problemTitle } from '../lib/problems'
import { supabase } from '../lib/supabase'
import { Card } from '../components/ui'
import { btn, input } from '../components/styles'

interface Sub { id: string; user_id: string; problem_id: string; language: string; passed: boolean; created_at: string; code_length: number }

const JOBS = [
  ['pick_daily', '📅 Pick daily'],
  ['nightly_streaks', '🔥 Nightly streaks'],
  ['close_season', '🏁 Close last week'],
  ['close_season_current', '🏁 Close THIS week (test)'],
  ['close_group_goal', '🤝 Close group goal'],
  ['reset_pass', '🎟️ Reset pass'],
  ['expire_bounties', '💰 Expire bounties'],
  ['expire_duels', '⚔️ Expire duels'],
  ['tick_arenas', '🏟️ Tick arenas'],
] as const

/** SPEC §21: adjust MP with a reason, delete a submission, recompute stats, run jobs by hand. */
export default function Admin() {
  const { profile } = useAuth()
  const { rows } = useLeaderboard()
  const { push } = useToasts()
  const [userId, setUserId] = useState('')
  const [delta, setDelta] = useState(0)
  const [note, setNote] = useState('')
  const [subs, setSubs] = useState<Sub[]>([])
  const [out, setOut] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    supabase.from('submissions').select('id, user_id, problem_id, language, passed, created_at, code_length').order('created_at', { ascending: false }).limit(40)
      .then(({ data }) => data && setSubs(data as Sub[]))
  }, [version])

  if (!profile?.is_admin) return <Navigate to="/" replace />

  const call = async (fn: string, args: Record<string, unknown>) => {
    const { data, error } = await supabase.rpc(fn, args)
    if (error) push({ tone: 'error', emoji: '🛠️', title: fn, body: error.message })
    else {
      setOut(JSON.stringify(data, null, 2))
      push({ tone: 'success', emoji: '🛠️', title: `${fn} ok` })
    }
    setVersion((v) => v + 1)
  }

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4">
      <h1 className="text-2xl font-black">🛠️ Admin</h1>
      <Card title="Adjust MP">
        <div className="grid gap-2 sm:grid-cols-[1fr_7rem_2fr_auto]">
          <select className={input} value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">Player…</option>
            {rows.map((r) => <option key={r.id} value={r.id}>{r.username} ({r.mp})</option>)}
          </select>
          <input className={input} type="number" value={delta} onChange={(e) => setDelta(Number(e.target.value))} />
          <input className={input} placeholder="Reason (required)" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className={btn.primary} disabled={!userId || !delta || !note.trim()} onClick={() => void call('admin_adjust_mp', { p_user: userId, p_delta: delta, p_note: note })}>Apply</button>
        </div>
      </Card>
      <Card title="Jobs & maintenance">
        <div className="flex flex-wrap gap-2">
          {JOBS.map(([job, label]) => <button key={job} className={btn.secondary} onClick={() => void call('admin_run_job', { p_job: job })}>{label}</button>)}
          <button className={btn.danger} onClick={() => void call('admin_recompute', {})}>♻️ Recompute stats</button>
        </div>
        {out && <pre className="mt-3 max-h-48 overflow-auto rounded-lg bg-zinc-950 p-3 text-xs">{out}</pre>}
      </Card>
      <Card title="Recent submissions">
        <ul className="divide-y divide-zinc-800 text-sm">
          {subs.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-2">
              <span>{s.passed ? '✅' : '❌'}</span>
              <span className="w-28 truncate">{rows.find((r) => r.id === s.user_id)?.username ?? '?'}</span>
              <span className="flex-1 truncate text-zinc-400">{problemTitle(s.problem_id)} · {s.language} · {s.code_length} chars</span>
              <span className="text-xs text-zinc-500">{new Date(s.created_at).toLocaleString()}</span>
              <button className={btn.ghost} onClick={() => { if (confirm('Delete this submission?')) void call('admin_delete_submission', { p_submission: s.id }) }}>🗑️</button>
            </li>
          ))}
        </ul>
      </Card>
    </main>
  )
}
