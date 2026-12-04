import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Admin, AdminUser } from '../../hooks/useAdmin'
import { useCrocLook } from '../../hooks/useEquipped'
import { useToasts } from '../../hooks/useToasts'
import { timeAgo } from '../../lib/feed'
import { frame, PANEL_DARK } from '../../lib/frame'
import type { Access } from '../../lib/types'
import { CritterAvatar } from '../pixel/Croc'
import { Chip, PixelButton } from '../pixel/kit'
import { input } from '../styles'
import { Modal } from '../ui'

const ACCESS_CHIP: Record<Access, { label: string; tone: 'croc' | 'mango' | 'danger' | 'stone' }> = {
  approved: { label: '✓ Member', tone: 'croc' },
  pending: { label: '⏳ Waiting', tone: 'mango' },
  rejected: { label: '✗ Rejected', tone: 'stone' },
  banned: { label: '⛔ Banned', tone: 'danger' },
}

export function UserFace({ u, size = 44 }: { u: AdminUser; size?: number }) {
  const look = useCrocLook(u)
  return <CritterAvatar species={look.species} skin={look.skin} hat={look.hat} size={size} pose={u.access === 'approved' ? 'happy' : 'idle'} />
}

/** A sign-up waiting at the gate: who they say they are, and two big buttons. */
export function RequestCard({ u, admin }: { u: AdminUser; admin: Admin }) {
  const { push } = useToasts()
  const [busy, setBusy] = useState(false)
  const decide = async (access: Access) => {
    setBusy(true)
    const { error } = await admin.setAccess(u.id, access)
    setBusy(false)
    if (error) push({ tone: 'error', emoji: '🚪', title: 'Access', body: error })
    else push({ tone: access === 'approved' ? 'success' : 'info', emoji: access === 'approved' ? '🎉' : '🚪', title: access === 'approved' ? `${u.username} is in!` : `${u.username} turned away` })
  }
  return (
    <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center" style={frame(PANEL_DARK, 2)} data-request={u.username}>
      <UserFace u={u} size={56} />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-ui text-lg font-extrabold">@{u.username ?? '(no handle yet)'}</p>
        <p className="text-xs text-zinc-400">{u.email ?? 'no email'} · via {u.provider} · signed up {timeAgo(u.created_at)}</p>
        {u.access_note ? (
          <p className="rounded-lg bg-zinc-950/60 p-2 text-sm text-zinc-200 italic">“{u.access_note}”</p>
        ) : (
          <p className="text-sm text-zinc-500">Hasn't said who they are yet.</p>
        )}
      </div>
      <div className="flex shrink-0 gap-2">
        <PixelButton tone="croc" disabled={busy} onClick={() => void decide('approved')}>Let in</PixelButton>
        <PixelButton tone="danger" disabled={busy} onClick={() => void decide('rejected')}>Reject</PixelButton>
      </div>
    </div>
  )
}

const FILTERS: { id: Access | 'all'; label: string }[] = [
  { id: 'all', label: 'Everyone' }, { id: 'approved', label: 'Members' }, { id: 'pending', label: 'Waiting' }, { id: 'rejected', label: 'Rejected' }, { id: 'banned', label: 'Banned' },
]

/** Everyone with a real account: search, filter, tap to edit. */
export function PeopleList({ users, admin }: { users: AdminUser[]; admin: Admin }) {
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Access | 'all'>('all')
  const [editing, setEditing] = useState<string | null>(null)
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    return users.filter((u) => (filter === 'all' || u.access === filter) && (!t || (u.username ?? '').includes(t) || (u.email ?? '').toLowerCase().includes(t)))
  }, [users, q, filter])
  const current = users.find((u) => u.id === editing)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${input} max-w-xs`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email…" aria-label="Search people" />
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Filter">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} onClick={() => setFilter(f.id)}
              className={`rounded-full px-2.5 py-1 font-ui text-xs font-bold ${filter === f.id ? 'bg-croc-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}>
              {f.label} ({f.id === 'all' ? users.length : users.filter((u) => u.access === f.id).length})
            </button>
          ))}
        </div>
      </div>
      <ul className="divide-y divide-zinc-800" aria-label="People">
        {shown.map((u) => (
          <li key={u.id}>
            <button type="button" onClick={() => setEditing(u.id)} className="flex w-full items-center gap-3 px-1 py-2 text-left hover:bg-zinc-800/60" aria-label={`Edit ${u.username ?? u.email}`}>
              <UserFace u={u} size={36} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 font-ui font-bold">@{u.username ?? '—'}{u.is_admin && <Chip tone="violet">admin</Chip>}</span>
                <span className="block truncate text-xs text-zinc-400">{u.email ?? ''}</span>
              </span>
              <span className="hidden text-right font-ui text-xs text-zinc-300 tabular-nums sm:block">{u.mp} MP · {u.coins} 🪙 · 🔥{u.streak} · {u.solved} solved</span>
              <Chip tone={ACCESS_CHIP[u.access].tone}>{ACCESS_CHIP[u.access].label}</Chip>
            </button>
          </li>
        ))}
        {shown.length === 0 && <li className="py-4 text-center text-sm text-zinc-400">Nobody matches.</li>}
      </ul>
      <Modal open={!!current} onClose={() => setEditing(null)} title={current ? `@${current.username ?? 'account'}` : ''}>
        {current && <UserEditor key={current.id} u={current} admin={admin} onDone={() => setEditing(null)} />}
      </Modal>
    </div>
  )
}

/** Edit one account. Each section saves on its own so nothing changes by accident. */
function UserEditor({ u, admin, onDone }: { u: AdminUser; admin: Admin; onDone: () => void }) {
  const { push } = useToasts()
  const [f, setF] = useState({ username: u.username ?? '', status: u.status ?? '', coins: u.coins, streak: u.streak, freezes: u.freezes })
  const [mp, setMp] = useState({ delta: 0, note: '' })
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const act = async (label: string, p: Promise<{ error: string | null }>, close = false) => {
    setBusy(true)
    const { error } = await p
    setBusy(false)
    if (error) push({ tone: 'error', emoji: '🛠️', title: label, body: error })
    else {
      push({ tone: 'success', emoji: '🛠️', title: `${label}: done` })
      if (close) onDone()
    }
  }
  const changed = f.username !== (u.username ?? '') || f.status !== (u.status ?? '') || f.coins !== u.coins || f.streak !== u.streak || f.freezes !== u.freezes
  const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0))
  const lab = 'font-ui text-xs font-bold text-zinc-400'

  return (
    <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1 text-sm" aria-label="Edit account">
      <div className="flex items-center gap-3">
        <UserFace u={u} size={52} />
        <div className="min-w-0 text-xs text-zinc-400">
          <p className="truncate">{u.email ?? 'no email'} · via {u.provider}</p>
          <p>Joined {timeAgo(u.created_at)}{u.last_sign_in_at ? ` · last sign-in ${timeAgo(u.last_sign_in_at)}` : ''}</p>
          {u.username && u.access === 'approved' && <Link to={`/profile/${u.username}`} className="font-bold text-billabong-300 underline">Open profile</Link>}
        </div>
      </div>
      {u.access_note && <p className="rounded-lg bg-zinc-950/60 p-2 text-zinc-300 italic">“{u.access_note}”</p>}

      <section className="space-y-1.5">
        <p className={lab}>Access</p>
        {u.is_admin ? <p className="text-zinc-300">This is you, the admin. Always in.</p> : (
          <div className="flex flex-wrap gap-1.5">
            {(['approved', 'pending', 'rejected', 'banned'] as Access[]).map((a) => (
              <PixelButton key={a} size="sm" tone={u.access === a ? ACCESS_CHIP[a].tone : 'stone'} disabled={busy || u.access === a}
                onClick={() => void act('Access', admin.setAccess(u.id, a))}>{ACCESS_CHIP[a].label}</PixelButton>
            ))}
          </div>
        )}
      </section>

      <section className="grid grid-cols-2 gap-2">
        <label className="col-span-2 space-y-1"><span className={lab}>Username</span><input className={input} value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase() })} /></label>
        <label className="col-span-2 space-y-1"><span className={lab}>Status line</span><input className={input} maxLength={80} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} /></label>
        <label className="space-y-1"><span className={lab}>Coins</span><input className={input} type="number" min={0} value={f.coins} onChange={(e) => setF({ ...f, coins: num(e.target.value) })} /></label>
        <label className="space-y-1"><span className={lab}>Streak</span><input className={input} type="number" min={0} value={f.streak} onChange={(e) => setF({ ...f, streak: num(e.target.value) })} /></label>
        <label className="space-y-1"><span className={lab}>Streak freezes (0–3)</span><input className={input} type="number" min={0} max={3} value={f.freezes} onChange={(e) => setF({ ...f, freezes: Math.min(3, num(e.target.value)) })} /></label>
        <div className="flex items-end justify-end">
          <PixelButton tone="croc" disabled={busy || !changed} onClick={() => void act('Save', admin.update(u.id, {
            username: f.username !== (u.username ?? '') ? f.username : undefined,
            status: f.status !== (u.status ?? '') ? f.status : undefined,
            coins: f.coins !== u.coins ? f.coins : undefined,
            streak: f.streak !== u.streak ? f.streak : undefined,
            freezes: f.freezes !== u.freezes ? f.freezes : undefined,
          }))}>Save changes</PixelButton>
        </div>
      </section>

      <section className="space-y-1.5">
        <p className={lab}>Adjust MP (now {u.mp}). Logged with your reason.</p>
        <div className="flex flex-wrap gap-2">
          <input className={`${input} w-24`} type="number" value={mp.delta} onChange={(e) => setMp({ ...mp, delta: Math.trunc(Number(e.target.value) || 0) })} aria-label="MP change" />
          <input className={`${input} min-w-0 flex-1`} placeholder="Reason" value={mp.note} onChange={(e) => setMp({ ...mp, note: e.target.value })} aria-label="MP reason" />
          <PixelButton tone="mango" disabled={busy || !mp.delta || !mp.note.trim()} onClick={() => void act('MP', admin.adjustMp(u.id, mp.delta, mp.note)).then(() => setMp({ delta: 0, note: '' }))}>Apply</PixelButton>
        </div>
      </section>

      {!u.is_admin && (
        <section className="space-y-1.5 rounded-xl border border-rose-500/40 bg-rose-500/5 p-2.5">
          <p className="font-ui text-xs font-bold text-rose-300">Danger zone: delete this account and everything in it. Type <b>{u.username ?? ''}</b> to confirm.</p>
          <div className="flex gap-2">
            <input className={`${input} min-w-0 flex-1`} value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-label="Type the username to confirm" />
            <PixelButton tone="danger" disabled={busy || confirm !== (u.username ?? '')} onClick={() => void act('Delete', admin.remove(u.id, confirm), true)}>Delete</PixelButton>
          </div>
        </section>
      )}
    </div>
  )
}
