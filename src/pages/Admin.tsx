import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAdmin } from '../hooks/useAdmin'
import { useAuth } from '../hooks/useAuth'
import { useToasts } from '../hooks/useToasts'
import { frame, PANEL_DARK } from '../lib/frame'
import { problemTitle } from '../lib/problems'
import { supabase } from '../lib/supabase'
import { PeopleList, RequestCard } from '../components/admin/People'
import { Chomp } from '../components/pixel/Croc'
import { Arcade, PixelButton, PixelCard, PixelTabs, SpeechBubble } from '../components/pixel/kit'
import { Spinner } from '../components/ui'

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
  ['purge_guests', '👻 Purge idle guests'],
] as const

/** Jobs + recent submissions (SPEC §21). */
function Tools({ names }: { names: Map<string, string> }) {
  const { push } = useToasts()
  const [subs, setSubs] = useState<Sub[]>([])
  const [out, setOut] = useState('')
  const [version, setVersion] = useState(0)
  useEffect(() => {
    void supabase.from('submissions').select('id, user_id, problem_id, language, passed, created_at, code_length').order('created_at', { ascending: false }).limit(40)
      .then(({ data }) => data && setSubs(data as Sub[]))
  }, [version])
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
    <div className="space-y-4">
      <PixelCard title="Jobs & maintenance" icon="hammer">
        <div className="flex flex-wrap gap-2">
          {JOBS.map(([job, label]) => <PixelButton key={job} size="sm" tone="stone" onClick={() => void call('admin_run_job', { p_job: job })}>{label}</PixelButton>)}
          <PixelButton size="sm" tone="danger" onClick={() => void call('admin_recompute', {})}>♻️ Recompute stats</PixelButton>
        </div>
        {out && <pre className="mt-3 max-h-48 overflow-auto rounded-lg bg-zinc-950 p-3 text-xs">{out}</pre>}
      </PixelCard>
      <PixelCard title="Recent submissions" icon="puzzle">
        <ul className="divide-y divide-zinc-800 text-sm">
          {subs.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-2">
              <span>{s.passed ? '✅' : '❌'}</span>
              <span className="w-28 truncate">{names.get(s.user_id) ?? '?'}</span>
              <span className="flex-1 truncate text-zinc-400">{problemTitle(s.problem_id)} · {s.language} · {s.code_length} chars</span>
              <span className="hidden text-xs text-zinc-500 sm:inline">{new Date(s.created_at).toLocaleString()}</span>
              <button className="px-1 text-zinc-400 hover:text-rose-300" aria-label="Delete submission" onClick={() => { if (confirm('Delete this submission?')) void call('admin_delete_submission', { p_submission: s.id }) }}>🗑️</button>
            </li>
          ))}
        </ul>
      </PixelCard>
    </div>
  )
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div className="px-3 py-2 text-center" style={frame(PANEL_DARK, 2)}>
      <Arcade className="text-xl text-amber-300 tabular-nums">{n}</Arcade>
      <p className="font-ui text-xs text-zinc-400">{label}</p>
    </div>
  )
}

/** SPEC §34 🛠️ The owner's control room: who gets in, who's who, and the old maintenance tools. Admin only, enforced server-side. */
export default function Admin() {
  const { profile } = useAuth()
  const admin = useAdmin()
  const [tab, setTab] = useState<'requests' | 'people' | 'tools'>('requests')
  if (!profile?.is_admin) return <Navigate to="/" replace />
  const users = admin.data?.users ?? []
  const pending = users.filter((u) => u.access === 'pending' && u.username)
  const members = users.filter((u) => u.access === 'approved').length
  const names = new Map(users.map((u) => [u.id, u.username ?? '?']))

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-3 pb-24 md:pb-6">
      <div className="flex flex-wrap items-end gap-3">
        <Chomp pose="cool" hat="crown" scale={1.8} />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-3xl">Control room</h1>
          <SpeechBubble className="mt-1 text-sm">{pending.length ? `${pending.length} critter${pending.length > 1 ? 's' : ''} knocking at the gate, boss.` : 'All quiet at the gate, boss.'}</SpeechBubble>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Stat n={members} label="members" />
          <Stat n={pending.length} label="waiting" />
          <Stat n={admin.data?.guests ?? 0} label={`guests (${admin.data?.guests_week ?? 0} this wk)`} />
        </div>
      </div>
      <PixelTabs value={tab} onChange={setTab} tabs={[
        { id: 'requests', label: `Requests${pending.length ? ` (${pending.length})` : ''}`, icon: 'bell' },
        { id: 'people', label: 'People', icon: 'user' },
        { id: 'tools', label: 'Tools', icon: 'hammer' },
      ]} />
      {admin.error && <p className="text-sm text-rose-300">{admin.error}</p>}
      {!admin.data ? <Spinner label="Opening the books…" /> : tab === 'requests' ? (
        pending.length === 0 ? (
          <PixelCard title="Nobody waiting" icon="bell"><p className="text-sm text-zinc-300">New sign-ups land here. You'll get a ping when someone asks to join.</p></PixelCard>
        ) : (
          <div className="space-y-2" aria-label="Requests">{pending.map((u) => <RequestCard key={u.id} u={u} admin={admin} />)}</div>
        )
      ) : tab === 'people' ? (
        <PixelCard title="People" icon="user"><PeopleList users={users} admin={admin} /></PixelCard>
      ) : (
        <Tools names={names} />
      )}
    </main>
  )
}
