import { useCallback, useEffect, useState } from 'react'
import { SOLUTION_REACTIONS } from '../lib/feed'
import { frame, PANEL_DARK } from '../lib/frame'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useCommentCounts } from '../hooks/useComments'
import { useGuest } from '../hooks/useCtx'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { Avatar } from './Avatar'
import { CommentThread } from './CommentThread'
import { PlayerName } from './PlayerName'
import { Empty, Spinner } from './ui'

interface Sub { id: string; user_id: string; language: string; code: string; runtime_ms: number | null; code_length: number; created_at: string }

/** SPEC §11.4: after you AC, see everyone's accepted solutions, react 🔥 🧠 🤡 😈, and roast them in threads. */
export function Solutions({ problemId }: { problemId: string }) {
  const { profile } = useAuth()
  const { isGuest, openSignup } = useGuest()
  const { byId } = useLeaderboard()
  const [subs, setSubs] = useState<Sub[] | null>(null)
  const [rx, setRx] = useState<Map<string, Map<string, string>>>(new Map())
  const [version, setVersion] = useState(0)
  const [open, setOpen] = useState<string | null>(null)
  const counts = useCommentCounts('solution', (subs ?? []).map((s) => s.id), version + (open ? 1 : 0))

  useEffect(() => {
    let cancelled = false
    supabase.from('submissions').select('id, user_id, language, code, runtime_ms, code_length, created_at').eq('problem_id', problemId).eq('passed', true)
      .order('created_at', { ascending: false }).then(async ({ data }) => {
        if (cancelled || !data) return
        const latest = new Map<string, Sub>()
        for (const s of data as Sub[]) if (!latest.has(`${s.user_id}:${s.language}`)) latest.set(`${s.user_id}:${s.language}`, s)
        const list = [...latest.values()]
        setSubs(list)
        const { data: r } = await supabase.from('solution_reactions').select('submission_id, user_id, emoji').in('submission_id', list.map((s) => s.id))
        if (cancelled || !r) return
        const m = new Map<string, Map<string, string>>()
        for (const x of r) {
          if (!m.has(x.submission_id)) m.set(x.submission_id, new Map())
          m.get(x.submission_id)!.set(x.user_id, x.emoji)
        }
        setRx(m)
      })
    return () => {
      cancelled = true
    }
  }, [problemId, version])

  const react = useCallback(async (subId: string, emoji: string) => {
    if (!profile) return
    if (isGuest) return openSignup('react to solutions')
    const mine = rx.get(subId)?.get(profile.id)
    if (mine === emoji) await supabase.from('solution_reactions').delete().eq('submission_id', subId).eq('user_id', profile.id)
    // only `emoji` is updatable (column grant), so switch reactions with UPDATE, not upsert
    else if (mine) await supabase.from('solution_reactions').update({ emoji }).eq('submission_id', subId).eq('user_id', profile.id)
    else await supabase.from('solution_reactions').insert({ submission_id: subId, user_id: profile.id, emoji })
    setVersion((v) => v + 1)
  }, [profile, rx, isGuest, openSignup])

  if (!subs) return <Spinner />
  if (!subs.length) return <Empty>No accepted solutions yet.</Empty>
  const score = (s: Sub) => [...(rx.get(s.id)?.values() ?? [])].filter((e) => e === '🔥').length
  return (
    <ul className="space-y-3">
      {[...subs].sort((a, b) => score(b) - score(a)).map((s) => {
        const who = byId.get(s.user_id)
        const rc = new Map<string, number>()
        rx.get(s.id)?.forEach((e) => rc.set(e, (rc.get(e) ?? 0) + 1))
        const mine = profile ? rx.get(s.id)?.get(profile.id) : undefined
        return (
          <li key={s.id} style={frame(PANEL_DARK, 2)}>
            <div className="flex items-center gap-2 px-2 py-1.5 text-sm" style={{ borderBottom: '2px solid #22332a' }}>
              <Avatar user={who} size={26} />
              <PlayerName username={who?.username ?? '…'} prestige={who?.prestige} equipped={who?.equipped} />
              <span className="font-ui text-xs text-zinc-400">{s.language} · {s.runtime_ms ?? '–'} ms · {s.code_length} chars</span>
            </div>
            <pre className="max-h-72 overflow-auto p-2 font-mono text-xs text-zinc-100">{s.code}</pre>
            <div className="flex flex-wrap items-center gap-1 px-2 py-1.5" style={{ borderTop: '2px solid #22332a' }}>
              {SOLUTION_REACTIONS.map((e) => (
                <button key={e} onClick={() => void react(s.id, e)} title={e === '😈' ? 'Most Cursed' : undefined} className={`px-1.5 text-sm ${mine === e ? 'bg-amber-400/25 ring-1 ring-amber-400/60' : 'bg-zinc-900 hover:bg-zinc-800'}`}>
                  {e} {rc.get(e) ? <span className="text-xs tabular-nums">{rc.get(e)}</span> : null}
                </button>
              ))}
              <button onClick={() => setOpen(open === s.id ? null : s.id)} className="ml-auto font-ui text-xs text-billabong-300 hover:text-white">
                💬 {counts[s.id] ?? 0} {open === s.id ? '▲' : 'roast / praise'}
              </button>
            </div>
            {open === s.id && (
              <div className="px-2 pb-2">
                <CommentThread type="solution" target={s.id} placeholder="Roast it or praise it…" emptyText="No comments. Be the first critic 🧐" />
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
