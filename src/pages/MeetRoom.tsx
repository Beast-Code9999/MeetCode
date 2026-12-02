import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ProblemStatement } from '../components/ProblemStatement'
import { skinPalette } from '../lib/skinPalette'
import { useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import confetti from 'canvas-confetti'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useAuth } from '../hooks/useAuth'
import { usePresence } from '../hooks/useCtx'
import { useCrocLook } from '../hooks/useEquipped'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { formatDuration, useNow } from '../hooks/useNow'
import { useToasts } from '../hooks/useToasts'
import { useWorkspace } from '../hooks/useWorkspace'
import { frame, PANEL_DARK } from '../lib/frame'
import { getProblem, PROBLEMS, type Problem } from '../lib/problems'
import type { Difficulty } from '../lib/ranking'
import { joinChannel } from '../lib/realtime'
import { play } from '../lib/sfx'
import { critterPeek } from '../lib/sprites'
import type { LeaderRow } from '../lib/types'
import { Avatar } from '../components/Avatar'
import { ChatPanel } from '../components/ChatPanel'
import { CodeEditor } from '../components/CodeEditor'
import { TestResults } from '../components/TestResults'

import { Arcade, Chip, PixelButton, PixelCard, SpeechBubble } from '../components/pixel/kit'
import { Sprite } from '../components/pixel/Sprite'

interface RoomState { problemId: string | null; startedAt: number | null; round: number }
interface Member { user_id: string; username: string; joined_at: number }
interface Prog { round: number; tests_passed: number; tests_total: number; solved_at: number | null }

function Swimmer({ user, pct }: { user?: LeaderRow; pct: number }) {
  const look = useCrocLook(user)
  const peek = useMemo(() => critterPeek(look.species, 'open'), [look.species])
  return (
    <motion.div className="absolute bottom-0" animate={{ left: `calc(${Math.min(100, pct)}% - ${pct >= 100 ? 54 : 0}px)` }} transition={{ type: 'spring', stiffness: 60, damping: 14 }}>
      <Sprite grid={peek} palette={skinPalette(look.skin, look.species)} scale={2} />
    </motion.div>
  )
}

/** A live Meet room: shared problem, critter race lanes, chat. Ephemeral (Realtime presence + broadcast). */
export default function MeetRoom() {
  const { code = '' } = useParams()
  const valid = /^[a-z0-9-]{4,40}$/.test(code)
  const { profile } = useAuth()
  const { byId } = useLeaderboard()
  const { push } = useToasts()
  const { setActivity } = usePresence()
  const now = useNow(250)
  const [members, setMembers] = useState<Member[]>([])
  const [state, setState] = useState<RoomState>({ problemId: null, startedAt: null, round: 0 })
  const [progress, setProgress] = useState<Record<string, Prog>>({})
  const [pickDiff, setPickDiff] = useState<Difficulty | 'Any'>('Medium')
  const [pickId, setPickId] = useState('')
  const channelRef = useRef<RealtimeChannel | null>(null)
  const [joinedAtMs] = useState(() => Date.now())
  const joinedAt = useRef(joinedAtMs)
  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  }, [state])

  const host = useMemo(() => [...members].sort((a, b) => a.joined_at - b.joined_at || a.user_id.localeCompare(b.user_id))[0], [members])
  const iAmHost = host?.user_id === profile?.id
  const iAmHostRef = useRef(iAmHost)
  useEffect(() => {
    iAmHostRef.current = iAmHost
  }, [iAmHost])

  useEffect(() => {
    if (!valid) return
    setActivity(null, null, code)
    return () => setActivity(null)
  }, [code, valid, setActivity])

  useEffect(() => {
    if (!valid || !profile?.username) return
    return joinChannel(`meet:${code}`, { config: { presence: { key: profile.id }, broadcast: { self: true } } }, (ch) => {
      channelRef.current = ch
      ch.on('presence', { event: 'sync' }, () => {
        setMembers(Object.values(ch.presenceState<Member>()).map((m) => m[0]))
      })
        .on('broadcast', { event: 'state' }, ({ payload }) => {
          const s = payload as RoomState
          if (s.round >= stateRef.current.round) {
            if (s.round > stateRef.current.round && s.startedAt) play('duel_start')
            setState(s)
          }
        })
        .on('broadcast', { event: 'hello' }, () => {
          if (iAmHostRef.current && stateRef.current.round > 0) void ch.send({ type: 'broadcast', event: 'state', payload: stateRef.current })
        })
        .on('broadcast', { event: 'progress' }, ({ payload }) => setProgress((p) => ({ ...p, [payload.user_id]: payload as Prog })))
        .subscribe((st) => {
          if (st === 'SUBSCRIBED') {
            void ch.track({ user_id: profile.id, username: profile.username, joined_at: joinedAt.current })
            void ch.send({ type: 'broadcast', event: 'hello', payload: {} })
          }
        })
    })
  }, [code, valid, profile?.id, profile?.username])

  const start = useCallback(() => {
    const pool = PROBLEMS.filter((p) => pickDiff === 'Any' || p.difficulty === pickDiff)
    const problemId = pickId || pool[Math.floor(Math.random() * pool.length)]?.id
    if (!problemId) return
    void channelRef.current?.send({ type: 'broadcast', event: 'state', payload: { problemId, startedAt: Date.now() + 4000, round: state.round + 1 } satisfies RoomState })
  }, [pickDiff, pickId, state.round])

  const problem = state.problemId ? getProblem(state.problemId) : undefined
  const started = !!state.startedAt && now >= state.startedAt
  const countdown = state.startedAt ? Math.ceil((state.startedAt - now) / 1000) : 0
  const roundProg = (uid: string) => (progress[uid]?.round === state.round ? progress[uid] : undefined)
  const finishers = members.map((m) => ({ m, p: roundProg(m.user_id) })).filter((x) => x.p?.solved_at).sort((a, b) => a.p!.solved_at! - b.p!.solved_at!)

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      push({ tone: 'success', croc: 'wink', title: 'Invite link copied', body: 'Paste it to your mates!' })
    } catch {
      push({ croc: 'wow', title: 'Copy failed', body: window.location.href })
    }
  }

  if (!valid) return <main className="p-10 text-center font-ui text-zinc-400">That's not a valid room code.</main>

  return (
    <main className="space-y-3 p-3 pb-24 md:pb-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-display text-2xl">🎉 Meet room <span className="text-croc-300">{code}</span></h1>
        <Chip tone="billabong">{members.length} critter{members.length === 1 ? '' : 's'} here</Chip>
        {host && <Chip tone="mango">👑 host: {host.username}</Chip>}
        <PixelButton size="sm" tone="stone" icon="poke" className="ml-auto" onClick={() => void share()}>Copy invite</PixelButton>
      </div>

      {/* race lanes */}
      <PixelCard title={problem ? `Round ${state.round}: ${problem.title}` : 'Waiting at the start line'} icon="trophy" action={started && <Arcade className="text-sm text-amber-300 tabular-nums">{formatDuration(now - (state.startedAt ?? now))}</Arcade>}>
        <div className="space-y-1.5">
          {members.map((m) => {
            const p = roundProg(m.user_id)
            const pct = p ? (p.tests_passed / Math.max(1, p.tests_total)) * 100 : 0
            const place = finishers.findIndex((f) => f.m.user_id === m.user_id)
            return (
              <div key={m.user_id} className="flex items-center gap-2">
                <Avatar user={byId.get(m.user_id)} size={28} />
                <span className="w-24 truncate font-ui text-sm">{m.username}</span>
                <div className="relative h-9 flex-1 overflow-hidden" style={{ ...frame({ edge: '#0b2a2a', fill: '#14534b', light: '#1d6b62', dark: '#103f39' }, 2) }}>
                  <div className="absolute inset-y-0 right-0 w-2 bg-[repeating-linear-gradient(0deg,#fff_0_4px,#0b1a0f_4px_8px)]" />
                  <Swimmer user={byId.get(m.user_id)} pct={pct} />
                </div>
                <span className="w-10 text-right font-ui text-sm">{place >= 0 ? ['🥇', '🥈', '🥉'][place] ?? `#${place + 1}` : p ? `${p.tests_passed}/${p.tests_total}` : '—'}</span>
              </div>
            )
          })}
        </div>
        {iAmHost && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select className="bg-zinc-950 px-2 py-1.5 font-ui text-sm" style={frame(PANEL_DARK, 2)} value={pickDiff} onChange={(e) => { setPickDiff(e.target.value as Difficulty | 'Any'); setPickId('') }}>
              {['Any', 'Easy', 'Medium', 'Hard'].map((d) => <option key={d}>{d}</option>)}
            </select>
            <select className="min-w-0 flex-1 bg-zinc-950 px-2 py-1.5 text-sm" style={frame(PANEL_DARK, 2)} value={pickId} onChange={(e) => setPickId(e.target.value)}>
              <option value="">🎲 Random {pickDiff === 'Any' ? '' : pickDiff} problem</option>
              {PROBLEMS.filter((p) => pickDiff === 'Any' || p.difficulty === pickDiff).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
            <PixelButton tone="sunset" icon="bolt" onClick={start}>{state.round ? 'Next round' : 'Start race'}</PixelButton>
          </div>
        )}
        {!iAmHost && !problem && <p className="mt-2 font-ui text-sm text-zinc-400">Waiting for {host?.username ?? 'the host'} to pick a problem…</p>}
      </PixelCard>

      <AnimatePresence>
        {state.startedAt && !started && (
          <motion.div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#050b07]/90" exit={{ opacity: 0 }}>
            <p className="font-ui text-xl text-zinc-200">{problem?.title}</p>
            <motion.span key={countdown} initial={{ scale: 3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mt-4 font-arcade text-6xl text-amber-300 text-outline">
              {countdown > 3 ? 'READY' : countdown}
            </motion.span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(18rem,1fr)]">
        {problem && started ? (
          <RaceWorkspace
            key={`${state.round}:${problem.id}`}
            code={code}
            problem={problem}
            onProgress={(p) => {
              const prog: Prog = { round: state.round, ...p }
              void channelRef.current?.send({ type: 'broadcast', event: 'progress', payload: { user_id: profile?.id, ...prog } })
              if (p.solved_at && !finishers.length) {
                play('rankup')
                confetti({ particleCount: 120, spread: 90, zIndex: 9999 })
              }
            }}
          />
        ) : (
          <PixelCard className="flex min-h-[18rem] items-center justify-center" bodyClass="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <div className="flex -space-x-3">{members.slice(0, 8).map((m) => <Avatar key={m.user_id} user={byId.get(m.user_id)} size={64} pose="happy" alive />)}</div>
            <SpeechBubble tail="bottom">{members.length < 2 ? 'Copy the invite link and drag some mates in!' : iAmHost ? 'Everyone\'s here? Pick a problem and start the race!' : 'Stretch those claws… the race starts soon.'}</SpeechBubble>
          </PixelCard>
        )}
        <PixelCard title="Room chat" icon="chat" className="flex min-h-0 flex-col" bodyClass="flex min-h-0 flex-1 flex-col">
          <ChatPanel room={`meet:${code}`} compact className="h-[26rem] lg:h-[34rem]" placeholder="Hype the room… (@ to mention)" />
        </PixelCard>
      </div>
    </main>
  )
}

function RaceWorkspace({ code, problem, onProgress }: { code: string; problem: Problem; onProgress: (p: { tests_passed: number; tests_total: number; solved_at: number | null }) => void }) {
  const ws = useWorkspace(problem, `meet:${code}`)
  const [shake, setShake] = useState(0)
  const [solved, setSolved] = useState(false)
  const run = async (submit: boolean) => {
    const res = submit ? (await ws.doSubmit()).run : await ws.doRun()
    const done = res.passed && submit
    if (done) setSolved(true)
    onProgress({ tests_passed: res.testsPassed, tests_total: res.testsTotal, solved_at: done ? Date.now() : null })
    if (!res.passed) setShake((s) => s + 1)
  }
  return (
    <section className="flex min-h-0 flex-col gap-3">
      <details className="p-2 text-sm" style={frame(PANEL_DARK, 2)} open>
        <summary className="cursor-pointer font-ui font-bold">{problem.title} · {problem.difficulty}</summary>
        <div className="max-h-48 overflow-y-auto"><ProblemStatement problem={problem} solved={false} /></div>
      </details>
      <CodeEditor ws={ws} shakeKey={shake} className="h-[50vh]" />
      <div className="flex items-center gap-2">
        <PixelButton tone="stone" icon="bolt" onClick={() => void run(false)} disabled={!!ws.busy || !ws.ready}>Run</PixelButton>
        <PixelButton size="lg" onClick={() => void run(true)} disabled={!!ws.busy || !ws.ready || solved}>{solved ? '✓ Finished!' : ws.busy === 'submit' ? 'Chomping…' : 'Submit'}</PixelButton>
      </div>
      {ws.run && <div className="max-h-60 overflow-y-auto p-2 text-sm" style={frame(PANEL_DARK, 2)}><TestResults result={ws.run} problem={problem} /></div>}
    </section>
  )
}
