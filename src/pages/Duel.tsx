import { useCallback, useEffect, useRef, useState } from 'react'
import { ProblemStatement } from '../components/ProblemStatement'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, animate, motion, useReducedMotion } from 'framer-motion'
import confetti from 'canvas-confetti'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useAuth } from '../hooks/useAuth'
import { usePresence } from '../hooks/useCtx'
import { useCrocLook } from '../hooks/useEquipped'
import { useInventory } from '../hooks/useInventory'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { formatDuration, useNow } from '../hooks/useNow'
import { useToasts } from '../hooks/useToasts'
import { useWorkspace } from '../hooks/useWorkspace'
import { frame, PANEL_DARK } from '../lib/frame'
import { getProblem, type Problem } from '../lib/problems'
import { quip } from '../lib/quips'
import { joinChannel, uniqueTopic } from '../lib/realtime'
import { ATTACKS, EFFECT_SECONDS, SHOP, type PowerupKey } from '../lib/shop'
import { play } from '../lib/sfx'
import { supabase } from '../lib/supabase'
import type { Duel as DuelT, LeaderRow, Profile } from '../lib/types'
import { ChatPanel } from '../components/ChatPanel'
import { CodeEditor } from '../components/CodeEditor'
import { TestResults } from '../components/TestResults'
import { Chomp, Critter, type Pose } from '../components/pixel/Croc'
import { Arcade, Chip, PixelButton, PixelCard, SpeechBubble } from '../components/pixel/kit'
import { PixelIcon } from '../components/pixel/PixelIcon'
import { Spinner } from '../components/ui'

interface Progress { tests_passed: number; tests_total: number; solved?: boolean }
type Effect = 'fog' | 'shuffle' | 'freeze_ray'
const VICTIM_TEXT: Record<Effect, string> = {
  fog: 'Your editor is fogged for 10s',
  shuffle: 'Your test panel is hidden for 60s',
  freeze_ray: "You can't submit for 20s",
}

export default function DuelPage() {
  const { id = '' } = useParams()
  const [duel, setDuel] = useState<DuelT | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    let cancelled = false
    supabase.from('duels').select('*').eq('id', id).maybeSingle().then(({ data }) => {
      if (cancelled) return
      if (!data) setMissing(true)
      else setDuel(data as DuelT)
    })
    const ch = supabase
      .channel(uniqueTopic(`duel-row:${id}`))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'duels', filter: `id=eq.${id}` }, (p) => setDuel(p.new as DuelT))
      .subscribe()
    return () => {
      cancelled = true
      void supabase.removeChannel(ch)
    }
  }, [id])

  if (missing) return <main className="p-10 text-center font-ui text-zinc-400">Duel not found (or you're not in it).</main>
  if (!duel) return <Spinner label="Loading duel…" />
  if (duel.status === 'pending') return <Pending duel={duel} />
  if (duel.status === 'declined' || duel.status === 'expired')
    return (
      <main className="flex flex-col items-center p-10 text-center">
        <Chomp pose={duel.status === 'declined' ? 'sad' : 'sleep'} scale={3} />
        <SpeechBubble tail="bottom" className="mt-3">This duel was {duel.status}. {duel.status === 'declined' ? 'Chicken! 🐔' : 'Nobody answered in time.'}</SpeechBubble>
        <PixelButton to="/" className="mt-6">Back to the billabong</PixelButton>
      </main>
    )
  const problem = duel.problem_id ? getProblem(duel.problem_id) : undefined
  if (!problem) return <main className="p-10 text-center font-ui text-zinc-400">Unknown duel problem.</main>
  return duel.status === 'active' ? <Arena duel={duel} problem={problem} /> : <Result duel={duel} problem={problem} />
}

function useOpponent(duel: DuelT) {
  const { profile } = useAuth()
  const { byId } = useLeaderboard()
  const me = profile?.id
  const otherId = duel.challenger === me ? duel.opponent : duel.challenger
  return { me, otherId, other: byId.get(otherId), mine: (me ? byId.get(me) : undefined) as LeaderRow | Profile | undefined }
}

function Fighter({ user, pose, flip, scale = 2.4 }: { user?: LeaderRow | Profile; pose: Pose; flip?: boolean; scale?: number }) {
  const look = useCrocLook(user)
  return <Critter species={look.species} skin={look.skin} hat={look.hat} pose={pose} flip={flip} scale={scale} chomping={pose === 'chomp'} />
}

function Pending({ duel }: { duel: DuelT }) {
  const { me, other, mine } = useOpponent(duel)
  const { push } = useToasts()
  const now = useNow()
  const left = new Date(duel.created_at).getTime() + 10 * 60_000 - now
  const respond = async (accept: boolean) => {
    const { error } = await supabase.rpc('respond_duel', { p_duel: duel.id, p_accept: accept })
    if (error) push({ tone: 'error', croc: 'wow', title: 'Duel', body: error.message })
  }
  return (
    <main className="mx-auto flex max-w-3xl flex-col items-center p-6 pb-24 text-center">
      <div className="flex items-end justify-center gap-2 sm:gap-8">
        <Fighter user={mine} pose="angry" />
        <motion.div animate={{ scale: [1, 1.2, 1] }} transition={{ repeat: Infinity, duration: 0.8 }}><Arcade className="text-3xl text-sunset-400 text-outline">VS</Arcade></motion.div>
        <Fighter user={other} pose="idle" flip />
      </div>
      <h1 className="mt-4 font-display text-2xl">{duel.difficulty} duel vs {other?.username ?? '…'}</h1>
      {duel.wager && <p className="mt-1 font-ui text-amber-300">🤝 Wager: “{duel.wager}”</p>}
      <Arcade className="mt-4 block text-2xl tabular-nums">{formatDuration(left)}</Arcade>
      {duel.challenger === me ? (
        <p className="mt-2 font-ui text-zinc-300">Waiting for {other?.username} to accept… 👀</p>
      ) : (
        <div className="mt-6 flex justify-center gap-3">
          <PixelButton tone="stone" onClick={() => void respond(false)}>Decline 🐔</PixelButton>
          <PixelButton tone="sunset" size="lg" icon="sword" onClick={() => void respond(true)}>Accept</PixelButton>
        </div>
      )}
    </main>
  )
}

function HpBar({ p, flip }: { p: Progress; flip?: boolean }) {
  const pct = (p.tests_passed / Math.max(1, p.tests_total)) * 100
  return (
    <div className={`h-6 flex-1 ${flip ? 'rotate-180' : ''}`} style={frame(PANEL_DARK, 2)}>
      <motion.div
        className="h-full"
        animate={{ width: `${pct}%` }}
        style={{ background: p.solved ? 'linear-gradient(#ffe08a 0 35%, #f5a623 35%)' : 'linear-gradient(#86dc4c 0 35%, #43a01f 35%)' }}
      />
    </div>
  )
}

function Arena({ duel, problem }: { duel: DuelT; problem: Problem }) {
  const { me, otherId, other, mine } = useOpponent(duel)
  const { push } = useToasts()
  const { setActivity } = usePresence()
  const { inv, reload: reloadInv } = useInventory()
  const ws = useWorkspace(problem, `duel:${duel.id}`)
  const now = useNow(250)
  const [opp, setOpp] = useState<Progress>({ tests_passed: 0, tests_total: problem.tests.length })
  const [mineP, setMineP] = useState<Progress>({ tests_passed: 0, tests_total: problem.tests.length })
  const [effects, setEffects] = useState<Partial<Record<Effect, number>>>({})
  const [hit, setHit] = useState(0)
  const [shake, setShake] = useState(0)
  const [usedCount, setUsedCount] = useState(0)
  const channelRef = useRef<RealtimeChannel | null>(null)
  const startedAt = new Date(duel.started_at!).getTime()
  const endsAt = new Date(duel.ends_at!).getTime()
  const countdown = Math.ceil((startedAt - now) / 1000)
  const live = now >= startedAt
  const finishing = useRef(false)
  const mineRef = useRef(mineP)
  useEffect(() => {
    mineRef.current = mineP
  }, [mineP])

  useEffect(() => {
    setActivity(null, 'is in a duel ⚔️')
    return () => setActivity(null)
  }, [setActivity])

  // duel:{id} broadcast — progress + power-ups only, never code (SPEC §7.1.5).
  useEffect(() => {
    return joinChannel(`duel:${duel.id}`, { config: { broadcast: { self: false } } }, (ch) => {
      channelRef.current = ch
      ch.on('broadcast', { event: 'progress' }, ({ payload }) => {
        if (payload.user_id === otherId) setOpp(payload as Progress)
      })
        .on('broadcast', { event: 'hello' }, () => void ch.send({ type: 'broadcast', event: 'progress', payload: { user_id: me, ...mineRef.current } }))
        .on('broadcast', { event: 'powerup' }, ({ payload }) => {
          if (payload.target !== me) return
          const p = payload.powerup as Effect
          if (payload.blocked) {
            push({ croc: 'cool', title: `Your Shield blocked ${SHOP[p].name}!` })
            return
          }
          play('powerup_hit')
          setHit((h) => h + 1)
          setEffects((e) => ({ ...e, [p]: Date.now() + EFFECT_SECONDS[p] * 1000 }))
          push({ tone: 'error', emoji: SHOP[p].emoji, title: `Hit by ${SHOP[p].name}!`, body: VICTIM_TEXT[p] })
        })
        .subscribe((st) => {
          if (st === 'SUBSCRIBED') void ch.send({ type: 'broadcast', event: 'hello', payload: {} })
        })
    })
  }, [duel.id, me, otherId, push])

  useEffect(() => {
    if (!live && countdown === 3) play('duel_start')
  }, [countdown, live])
  // The problem is "opened" when the duel goes live (Speed bonus clock, SPEC §3.2).
  useEffect(() => {
    if (live) supabase.rpc('open_problem', { p_problem_id: problem.id }).then(() => {})
  }, [live, problem.id])

  // Time's up → resolve on the server (most tests passed wins).
  useEffect(() => {
    if (now >= endsAt && !finishing.current) {
      finishing.current = true
      supabase.rpc('finish_duel', { p_duel: duel.id }).then(() => {}) // lazy builder: .then() sends it
    }
  }, [now, endsAt, duel.id])

  const active = (e: Effect) => (effects[e] ?? 0) > now
  const submit = async () => {
    const { run, response } = await ws.doSubmit('duel', duel.id)
    const prog = { tests_passed: run.testsPassed, tests_total: run.testsTotal, solved: run.passed }
    setMineP(prog)
    void channelRef.current?.send({ type: 'broadcast', event: 'progress', payload: { user_id: me, ...prog } })
    if (!run.passed || !response) setShake((s) => s + 1)
  }
  const fire = async (p: PowerupKey) => {
    const { data, error } = await supabase.rpc('use_powerup', { p_duel: duel.id, p_powerup: p })
    if (error) return push({ tone: 'error', croc: 'wow', title: 'Power-up', body: error.message })
    setUsedCount((n) => n + 1)
    reloadInv()
    const r = data as { blocked: boolean; target: string }
    void channelRef.current?.send({ type: 'broadcast', event: 'powerup', payload: { powerup: p, target: r.target, blocked: r.blocked } })
    push(r.blocked ? { croc: 'sad', title: `${other?.username} had a Shield. Blocked!` } : { tone: 'success', emoji: SHOP[p].emoji, title: `${SHOP[p].name} landed!` })
  }

  return (
    <main className="relative space-y-3 p-3 pb-24 md:pb-3">
      <AnimatePresence>
        {!live && (
          <motion.div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#050b07]/95" exit={{ opacity: 0 }}>
            <div className="flex items-end gap-4 sm:gap-12">
              <motion.div initial={{ x: -300 }} animate={{ x: 0 }} transition={{ type: 'spring', stiffness: 120 }}><Fighter user={mine} pose="angry" scale={3} /></motion.div>
              <Arcade className="mb-8 text-4xl text-sunset-400 text-outline">VS</Arcade>
              <motion.div initial={{ x: 300 }} animate={{ x: 0 }} transition={{ type: 'spring', stiffness: 120 }}><Fighter user={other} pose="angry" flip scale={3} /></motion.div>
            </div>
            <div className="mt-4 flex gap-16 font-ui text-lg">
              <span>{mine?.username}</span>
              <span>{other?.username}</span>
            </div>
            <motion.span key={countdown} initial={{ scale: 3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mt-6 font-arcade text-6xl text-amber-300 text-outline">
              {countdown > 3 ? 'READY' : countdown <= 0 ? 'CHOMP!' : countdown}
            </motion.span>
          </motion.div>
        )}
      </AnimatePresence>
      {hit > 0 && <motion.div key={hit} className="pointer-events-none fixed inset-0 z-40 bg-rose-500" initial={{ opacity: 0.45 }} animate={{ opacity: 0 }} transition={{ duration: 0.6 }} />}

      {/* fighting-game header */}
      <div className="flex items-center gap-2 p-2" style={frame(PANEL_DARK, 3, '#050b07')}>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="hidden sm:block"><Fighter user={mine} pose={mineP.solved ? 'chomp' : 'idle'} scale={0.9} /></span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-ui text-sm font-bold">{mine?.username} <span className="text-zinc-400">(you)</span></p>
            <HpBar p={mineP} />
            <p className="font-ui text-[11px] text-zinc-400 tabular-nums">{mineP.tests_passed}/{mineP.tests_total} tests</p>
          </div>
        </div>
        <div className="px-2 text-center">
          <Arcade className={`text-xl tabular-nums ${endsAt - now < 60_000 ? 'text-rose-400' : 'text-amber-300'}`}>{formatDuration(endsAt - now)}</Arcade>
          <p className="font-ui text-[11px] text-zinc-400">{problem.difficulty}</p>
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="min-w-0 flex-1 text-right">
            <p className="truncate font-ui text-sm font-bold">{other?.username}</p>
            <HpBar p={opp} flip />
            <p className="font-ui text-[11px] text-zinc-400 tabular-nums">{opp.tests_passed}/{opp.tests_total} tests</p>
          </div>
          <span className="hidden sm:block"><Fighter user={other} pose={opp.solved ? 'chomp' : 'idle'} flip scale={0.9} /></span>
        </div>
      </div>

      <div className="grid gap-3 lg:h-[calc(100vh-12rem)] lg:grid-cols-[minmax(0,3fr)_minmax(17rem,1fr)]">
        <section className="flex min-h-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-ui text-xl font-extrabold tracking-tight">⚔️ {problem.title}</h1>
            {duel.wager && <Chip tone="mango">🤝 {duel.wager}</Chip>}
          </div>
          <details className="p-2 text-sm" style={frame(PANEL_DARK, 2)} open>
            <summary className="cursor-pointer font-ui font-bold">Problem</summary>
            <div className="max-h-40 overflow-y-auto"><ProblemStatement problem={problem} solved={false} /></div>
          </details>
          <CodeEditor ws={ws} shakeKey={shake} blurred={active('fog')} className="h-[48vh] lg:h-auto lg:flex-1" />
          <div className="flex items-center gap-2">
            <PixelButton tone="stone" icon="bolt" onClick={() => void ws.doRun()} disabled={!!ws.busy || !ws.ready || !live}>Run</PixelButton>
            <PixelButton size="lg" onClick={() => void submit()} disabled={!!ws.busy || !ws.ready || !live || active('freeze_ray')}>
              {active('freeze_ray') ? `🧊 Frozen ${Math.ceil(((effects.freeze_ray ?? 0) - now) / 1000)}s` : ws.busy === 'submit' ? 'Chomping…' : 'Submit'}
            </PixelButton>
          </div>
          <div className="max-h-56 overflow-y-auto p-2 text-sm" style={frame(PANEL_DARK, 2)}>
            {active('shuffle') ? <p className="text-center font-ui text-xl">🔀 Test panel shuffled away… {Math.ceil(((effects.shuffle ?? 0) - now) / 1000)}s</p> : ws.run ? <TestResults result={ws.run} problem={problem} /> : <p className="font-ui text-zinc-400">Run your code to see results.</p>}
          </div>
        </section>

        <aside className="flex min-h-0 flex-col gap-3">
          <PixelCard title="Power-ups" icon="bolt" action={<span className="font-ui text-xs text-zinc-400">{usedCount}/2 used</span>}>
            <div className="grid grid-cols-3 gap-2">
              {ATTACKS.map((p) => (
                <button key={p} disabled={!live || !(inv[p] ?? 0) || usedCount >= 2} onClick={() => void fire(p)} title={SHOP[p].effect} className="px-press flex flex-col items-center p-1.5 disabled:opacity-30" style={frame(PANEL_DARK, 2)}>
                  <PixelIcon name={p === 'freeze_ray' ? 'ice' : (p as 'fog' | 'shuffle')} size={24} />
                  <span className="font-ui text-[11px]">{SHOP[p].name} ×{inv[p] ?? 0}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 font-ui text-xs text-zinc-400">🛡️ Shields: {inv.shield ?? 0} (auto) · <Link to="/shop" className="text-amber-300">shop</Link></p>
          </PixelCard>
          <PixelCard title="Trash talk" icon="chat" className="flex min-h-0 flex-1 flex-col" bodyClass="flex min-h-0 flex-1 flex-col">
            <ChatPanel room={`duel:${duel.id}`} compact className="h-72 lg:h-auto lg:flex-1" placeholder="Talk your talk… (only you two see this)" />
          </PixelCard>
        </aside>
      </div>
    </main>
  )
}

interface DuelSolution { user_id: string; language: string; code: string; passed: boolean; tests_passed: number; tests_total: number }

function Result({ duel, problem }: { duel: DuelT; problem: Problem }) {
  const { me, otherId, other, mine } = useOpponent(duel)
  const navigate = useNavigate()
  const { push } = useToasts()
  const reduce = useReducedMotion()
  const [sols, setSols] = useState<DuelSolution[]>([])
  const [shown, setShown] = useState(0)
  const won = duel.winner === me
  const draw = duel.winner === null
  const delta = (duel.mp_delta ?? 0) * (won ? 1 : -1)
  const [line] = useState(() => quip(won ? 'duelWin' : 'duelLoss'))

  useEffect(() => {
    supabase.rpc('get_duel_solutions', { p_duel: duel.id }).then(({ data }) => data && setSols(data as DuelSolution[]))
  }, [duel.id])
  useEffect(() => {
    if (won) {
      play('rankup')
      if (!reduce) confetti({ particleCount: 200, spread: 120, origin: { y: 0.5 }, zIndex: 9999, colors: ['#5cc531', '#ffc53d', '#ff6fa8'] })
    } else if (!draw) play('ko')
    const c = animate(0, delta, { duration: 1.2, onUpdate: (v) => setShown(Math.round(v)) })
    return () => c.stop()
  }, [won, draw, delta, reduce])

  const rematch = useCallback(async () => {
    const { data, error } = await supabase.rpc('create_duel', { p_opponent: otherId, p_difficulty: duel.difficulty, p_wager: duel.wager, p_rematch_of: duel.id })
    if (error) return push({ tone: 'error', croc: 'wow', title: 'Rematch', body: error.message })
    navigate(`/duel/${data as string}`)
  }, [otherId, duel, navigate, push])

  const solFor = (uid: string | undefined) => sols.find((s) => s.user_id === uid)
  const winnerIsMe = duel.winner === me

  return (
    <main className="mx-auto max-w-6xl space-y-4 p-3 pb-24">
      <div className="flex flex-col items-center py-4 text-center">
        <div className="flex items-end gap-6 sm:gap-16">
          <Fighter user={mine} pose={draw ? 'idle' : winnerIsMe ? 'chomp' : 'dead'} scale={2.6} />
          <Fighter user={other} pose={draw ? 'idle' : winnerIsMe ? 'dead' : 'chomp'} flip scale={2.6} />
        </div>
        <motion.div initial={reduce ? undefined : { scale: 4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 12 }}>
          <Arcade className={`mt-4 block text-4xl text-outline sm:text-5xl ${draw ? 'text-zinc-200' : won ? 'text-amber-300' : 'text-rose-400'}`}>{draw ? 'DRAW' : won ? 'K.O.!' : 'DEFEAT'}</Arcade>
        </motion.div>
        <p className="mt-2 font-ui text-zinc-300">{problem.title} vs {other?.username}</p>
        {!draw && <Arcade className={`mt-3 block text-3xl tabular-nums ${won ? 'text-croc-400' : 'text-rose-400'}`}>{shown > 0 ? '+' : ''}{shown} MP</Arcade>}
        <SpeechBubble tail="bottom" className="mt-4">{draw ? 'Honours even. Run it back?' : line}</SpeechBubble>
        {duel.wager && !draw && <p className="mt-3 font-ui text-amber-300">🤝 “{duel.wager}”: {won ? `${other?.username} owes you` : `you owe ${other?.username}`} (settle it in your debt ledger)</p>}
        <div className="mt-5 flex justify-center gap-3">
          <PixelButton size="lg" tone="sunset" icon="sword" onClick={() => void rematch()}>Rematch?</PixelButton>
          <PixelButton to="/" tone="stone">Billabong</PixelButton>
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        {[{ id: me, label: 'You' }, { id: otherId, label: other?.username ?? 'Opponent' }].map(({ id, label }) => {
          const s = solFor(id)
          return (
            <PixelCard key={label} title={<span>{label} {duel.winner === id && '🏆'}</span>} action={s && <span className="font-ui text-xs text-zinc-400">{s.language} · {s.tests_passed}/{s.tests_total}</span>}>
              {s ? <pre className="max-h-96 overflow-auto p-2 font-mono text-xs" style={frame(PANEL_DARK, 2)}>{s.code}</pre> : <p className="font-ui text-sm text-zinc-400">No submission. 👻</p>}
            </PixelCard>
          )
        })}
      </div>
    </main>
  )
}
