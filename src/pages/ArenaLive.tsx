import { useCallback, useEffect, useRef, useState } from 'react'
import { ProblemStatement } from '../components/ProblemStatement'
import { Link, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import confetti from 'canvas-confetti'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useAuth } from '../hooks/useAuth'
import { usePresence } from '../hooks/useCtx'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { formatDuration, useNow } from '../hooks/useNow'
import { useToasts } from '../hooks/useToasts'
import { useWorkspace } from '../hooks/useWorkspace'
import { getProblem, type Problem } from '../lib/problems'
import { play } from '../lib/sfx'
import { joinChannel } from '../lib/realtime'
import { supabase } from '../lib/supabase'
import { Avatar } from '../components/Avatar'
import { ChatPanel } from '../components/ChatPanel'
import { frame, PANEL_DARK } from '../lib/frame'
import { Arcade, Chip, PixelButton, PixelCard, PixelBar } from '../components/pixel/kit'
import { Chomp } from '../components/pixel/Croc'
import { CodeEditor } from '../components/CodeEditor'
import { TestResults } from '../components/TestResults'
import { Spinner } from '../components/ui'
import type { ArenaRow } from './ArenaList'

interface Prog { tests_passed: number; tests_total: number; solved: boolean; round: number }
const SPAM = ['🔥', '😱', '💀', '🤡', '🧠', '👏']

export default function ArenaLive() {
  const { id = '' } = useParams()
  const { profile } = useAuth()
  const { byId } = useLeaderboard()
  const { push } = useToasts()
  const { setActivity } = usePresence()
  const now = useNow(500)
  const [arena, setArena] = useState<ArenaRow | null>(null)
  const [missing, setMissing] = useState(false)
  const [progress, setProgress] = useState<Record<string, Prog>>({})
  const [floaters, setFloaters] = useState<{ id: number; emoji: string; x: number }[]>([])
  const [version, setVersion] = useState(0)
  const channelRef = useRef<RealtimeChannel | null>(null)
  const ticking = useRef('')
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    supabase.from('arenas').select('*, arena_players(user_id, eliminated_round)').eq('id', id).maybeSingle().then(({ data }) => {
      if (cancelled) return
      if (!data) setMissing(true)
      else setArena(data as ArenaRow)
    })
    return () => {
      cancelled = true
    }
  }, [id, version])

  useEffect(() => {
    return joinChannel(`arena:${id}`, { config: { broadcast: { self: true } } }, (ch) => {
      channelRef.current = ch
      ch.on('postgres_changes', { event: '*', schema: 'public', table: 'arenas', filter: `id=eq.${id}` }, reload)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'arena_players', filter: `arena_id=eq.${id}` }, reload)
        .on('broadcast', { event: 'progress' }, ({ payload }) => setProgress((p) => ({ ...p, [payload.user_id]: payload as Prog })))
        .on('broadcast', { event: 'react' }, ({ payload }) => {
          const f = { id: Math.random(), emoji: String(payload.emoji), x: 10 + Math.random() * 80 }
          setFloaters((fs) => [...fs.slice(-30), f])
          setTimeout(() => setFloaters((fs) => fs.filter((x) => x.id !== f.id)), 2500)
        })
        .subscribe()
    })
  }, [id, reload])

  useEffect(() => {
    setActivity(null, 'is in the Battle Royale 🏟️')
    return () => setActivity(null)
  }, [setActivity])

  // Anyone watching nudges the server state machine when a deadline passes (cron does too).
  useEffect(() => {
    if (!arena) return
    const due = arena.status === 'scheduled' ? new Date(arena.scheduled_at).getTime() : arena.status === 'active' && arena.round_ends_at ? new Date(arena.round_ends_at).getTime() : null
    const key = `${arena.status}:${arena.round}`
    if (due && now >= due && ticking.current !== key) {
      ticking.current = key
      supabase.rpc('tick_arena', { p_arena: arena.id }).then(() => reload())
    }
  }, [arena, now, reload])

  const finished = arena?.status === 'finished'
  useEffect(() => {
    if (finished && arena?.winners?.includes(profile?.id ?? '')) {
      play('rankup')
      confetti({ particleCount: 250, spread: 140, zIndex: 9999 })
    }
  }, [finished, arena?.winners, profile?.id])

  if (missing) return <main className="p-10 text-center text-zinc-400">Arena not found.</main>
  if (!arena) return <Spinner label="Entering the arena…" />

  const players = arena.arena_players
  const me = players.find((p) => p.user_id === profile?.id)
  const alive = me && me.eliminated_round === null
  const problem = arena.round_problem_id ? getProblem(arena.round_problem_id) : undefined
  const startsIn = new Date(arena.scheduled_at).getTime() - now
  const roundLeft = arena.round_ends_at ? new Date(arena.round_ends_at).getTime() - now : 0

  const spam = (emoji: string) => void channelRef.current?.send({ type: 'broadcast', event: 'react', payload: { emoji } })
  const join = async () => {
    const { error } = await supabase.rpc('join_arena', { p_arena: arena.id })
    if (error) push({ tone: 'error', emoji: '🏟️', title: 'Arena', body: error.message })
    reload()
  }

  return (
    <main className="relative mx-auto max-w-7xl space-y-4 overflow-hidden p-3 pb-24 md:pb-6">
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 h-64">
        <AnimatePresence>
          {floaters.map((f) => (
            <motion.span key={f.id} className="absolute bottom-0 text-3xl" style={{ left: `${f.x}%` }} initial={{ y: 0, opacity: 1 }} animate={{ y: -240, opacity: 0 }} transition={{ duration: 2.4 }}>
              {f.emoji}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/arena" className="font-ui text-xs text-zinc-400 hover:text-zinc-200">← Arena</Link>
          <h1 className="font-display text-2xl">
            🏟️ Battle Royale {arena.status === 'active' && `· Round ${arena.round}/3`}
          </h1>
          <div className="mt-1 flex gap-2"><Chip tone="mango">💰 Pot {arena.pot || Math.round(players.length * 25 * 1.5)} MP</Chip><Chip tone="stone">{players.length} critters</Chip></div>
        </div>
        <div className="text-right">
          {arena.status === 'scheduled' && (
            <>
              <p className="font-ui text-xs text-zinc-400 uppercase">{startsIn > 10 * 60_000 ? 'Lobby opens 10 min before' : 'Starting in'}</p>
              <Arcade className="text-2xl tabular-nums">{formatDuration(startsIn)}</Arcade>
            </>
          )}
          {arena.status === 'active' && <Arcade className={`text-2xl tabular-nums ${roundLeft < 60_000 ? 'text-rose-400' : 'text-amber-300'}`}>{formatDuration(roundLeft)}</Arcade>}
        </div>
      </div>

      {arena.status === 'scheduled' && !me && <PixelButton size="lg" tone="sunset" icon="sword" onClick={() => void join()}>Join (25 MP entry)</PixelButton>}
      {arena.status === 'cancelled' && <PixelCard><p className="text-center font-ui text-zinc-300">Cancelled. Fewer than 3 critters showed up. 🦗</p></PixelCard>}
      {finished && (
        <PixelCard bodyClass="flex flex-col items-center py-4">
          <Chomp pose="happy" hat="crown" chomping scale={2.2} />
          <Arcade className="mt-3 text-center text-lg text-amber-300 sm:text-2xl">{(arena.winners ?? []).map((w) => byId.get(w)?.username ?? '?').join(' & ')} {(arena.winners?.length ?? 0) > 1 ? 'SPLIT' : 'TAKES'} THE {arena.pot} MP POT!</Arcade>
        </PixelCard>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <PixelCard title="Critters in the ring" icon="colosseum">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {players.map((p) => {
            const who = byId.get(p.user_id)
            const out = p.eliminated_round !== null
            const prog = progress[p.user_id]
            const pr = prog && prog.round === arena.round ? prog : undefined
            return (
              <motion.div key={p.user_id} layout className={`relative p-2 text-center ${out ? 'opacity-50' : ''}`} style={frame(PANEL_DARK, 2)}>
                <div className="flex justify-center"><Avatar user={who} size={52} dim={out} pose={out ? 'dead' : pr?.solved ? 'chomp' : 'idle'} /></div>
                <p className="mt-1 truncate font-ui text-sm font-bold">{who?.username ?? '…'}</p>
                {out ? (
                  <p className="font-ui text-xs font-bold text-rose-400">💀 OUT (R{p.eliminated_round})</p>
                ) : arena.status === 'active' ? (
                  <PixelBar value={pr ? pr.tests_passed / Math.max(1, pr.tests_total) : 0} tone={pr?.solved ? 'mango' : 'croc'} height={6} className="mt-1" />
                ) : arena.winners?.includes(p.user_id) ? <p className="font-ui text-xs text-amber-300">🏆 winner</p> : null}
              </motion.div>
            )
          })}
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {SPAM.map((e) => (
            <button key={e} onClick={() => spam(e)} className="px-press px-3 py-1 text-xl" style={frame(PANEL_DARK, 2)}>{e}</button>
          ))}
        </div>
      </PixelCard>
      <PixelCard title="Arena chat" icon="chat" bodyClass="flex flex-col">
        <ChatPanel room={`arena:${arena.id}`} compact className="h-80" placeholder="Heckle from the stands…" />
      </PixelCard>
      </div>

      {arena.status === 'active' && problem && alive && (
        <RoundWorkspace key={`${arena.round}:${problem.id}`} arenaId={arena.id} round={arena.round} problem={problem}
          onProgress={(prog) => void channelRef.current?.send({ type: 'broadcast', event: 'progress', payload: { user_id: profile?.id, ...prog } })} />
      )}
      {arena.status === 'active' && problem && !alive && (
        <PixelCard title={`Round ${arena.round}: ${problem.title}`}>
          <p className="font-ui text-sm text-zinc-300">{me ? "You're out. Spectate and spam reactions." : 'Spectating.'} 👀</p>
        </PixelCard>
      )}
    </main>
  )
}

function RoundWorkspace({ arenaId, round, problem, onProgress }: { arenaId: string; round: number; problem: Problem; onProgress: (p: Prog) => void }) {
  const ws = useWorkspace(problem, `arena:${arenaId}`)
  useEffect(() => {
    supabase.rpc('open_problem', { p_problem_id: problem.id }).then(() => {})
  }, [problem.id])
  const [shake, setShake] = useState(0)
  const [solved, setSolved] = useState(false)
  const submit = async () => {
    const { run, response } = await ws.doSubmit('arena', arenaId)
    onProgress({ tests_passed: run.testsPassed, tests_total: run.testsTotal, solved: run.passed && !!response, round })
    if (run.passed && response) setSolved(true)
    else setShake((s) => s + 1)
  }
  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <PixelCard title={`Round ${round}: ${problem.title} · ${problem.difficulty}`}>
        <div className="max-h-[50vh] overflow-y-auto"><ProblemStatement problem={problem} solved={false} /></div>
      </PixelCard>
      <div className="flex flex-col gap-3">
        <CodeEditor ws={ws} shakeKey={shake} className="h-[45vh]" />
        <div className="flex gap-2">
          <PixelButton tone="stone" icon="bolt" onClick={() => void ws.doRun()} disabled={!!ws.busy || !ws.ready}>Run</PixelButton>
          <PixelButton size="lg" onClick={() => void submit()} disabled={!!ws.busy || !ws.ready || solved}>
            {solved ? '✅ Safe this round' : ws.busy === 'submit' ? 'Chomping…' : 'Submit'}
          </PixelButton>
        </div>
        {ws.run && <div className="max-h-56 overflow-y-auto p-2 text-sm" style={frame(PANEL_DARK, 2)}><TestResults result={ws.run} problem={problem} /></div>}
      </div>
    </section>
  )
}
