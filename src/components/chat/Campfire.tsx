import { memo, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from '../../hooks/useAuth'
import { usePresence } from '../../hooks/useCtx'
import { useCrocLook } from '../../hooks/useEquipped'
import { useLeaderboard } from '../../hooks/useLeaderboard'
import { useNow } from '../../hooks/useNow'
import { useSky } from '../../hooks/useSky'
import { parsePoll, type ChatMessage } from '../../lib/chat'
import { chompMood, type ChompPost, type TodaySolve } from '../../lib/chomp'
import { problemTitle } from '../../lib/problems'
import { STICKERS } from '../../lib/stickers'
import type { CrocUser } from '../../lib/cosmetics'
import { Chomp, Critter, type Pose } from '../pixel/Croc'
import { SwampScene } from '../pixel/SwampScene'

const SAY_MS = 7000
const MAX_SEATS = 8

/** A crackling pixel fire: stones, logs, three flame frames, rising sparks. */
const FirePit = memo(function FirePit({ big }: { big: boolean }) {
  const f = (d: number) => ({ animation: `flick 0.45s steps(1) ${d}s infinite`, opacity: 0 })
  return (
    <svg viewBox="0 0 24 22" width={big ? 84 : 66} shapeRendering="crispEdges" aria-hidden className="overflow-visible">
      {/* flames: 3 frames */}
      <g style={f(0)}>
        <rect x={10} y={4} width={3} height={3} fill="#ffd23f" /><rect x={8} y={7} width={8} height={4} fill="#ff9f1c" />
        <rect x={7} y={11} width={10} height={4} fill="#ff6b1c" /><rect x={10} y={9} width={4} height={5} fill="#fff1a8" />
      </g>
      <g style={f(0.15)}>
        <rect x={11} y={3} width={2} height={3} fill="#ffd23f" /><rect x={8} y={6} width={7} height={5} fill="#ff9f1c" />
        <rect x={6} y={11} width={11} height={4} fill="#ff6b1c" /><rect x={9} y={9} width={4} height={5} fill="#fff1a8" />
      </g>
      <g style={f(0.3)}>
        <rect x={12} y={5} width={2} height={2} fill="#ffd23f" /><rect x={9} y={7} width={7} height={4} fill="#ff9f1c" />
        <rect x={7} y={10} width={10} height={5} fill="#ff6b1c" /><rect x={10} y={10} width={5} height={4} fill="#fff1a8" />
      </g>
      {/* logs + stones */}
      <rect x={4} y={15} width={16} height={3} fill="#6b3f1d" /><rect x={4} y={15} width={16} height={1} fill="#8a5a2b" />
      <rect x={7} y={17} width={10} height={2} fill="#4a2a12" />
      {[1, 5, 9, 13, 17, 20].map((x, i) => <rect key={x} x={x} y={18 + (i % 2)} width={4} height={3} fill={i % 2 ? '#7d8a86' : '#9aa6a2'} />)}
      {/* sparks */}
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={9 + i * 2} y={6} width={1} height={1} fill="#ffd23f" style={{ animation: `spark ${1.6 + i * 0.4}s linear ${i * 0.5}s infinite`, ['--dx' as string]: `${(i % 2 ? 1 : -1) * (2 + i)}px` }} />
      ))}
    </svg>
  )
})

interface Camper {
  id: string
  user: CrocUser & { username: string }
  problem?: string | null
  me: boolean
}

/** One critter on the bank: walks in, faces the fire, talks, types, dozes at night. */
function CamperSprite({ c, x, faceRight, saying, typing, dozing, small }: { c: Camper; x: number; faceRight: boolean; saying: string | null; typing: boolean; dozing: boolean; small: boolean }) {
  const look = useCrocLook(c.user)
  const [arriving, setArriving] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setArriving(false), 1300)
    return () => clearTimeout(t)
  }, [])
  const pose: Pose = saying ? 'happy' : typing ? 'think' : dozing ? 'sleep' : 'idle'
  const where = c.problem ? `on ${problemTitle(c.problem)}` : 'by the fire'
  return (
    <motion.div className="absolute bottom-[6%] z-10 flex -translate-x-1/2 flex-col items-center" style={{ left: `${x}%` }}
      initial={{ x: faceRight ? -260 : 260, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: faceRight ? -260 : 260, opacity: 0 }}
      transition={{ duration: 1.2, ease: 'easeOut' }}>
      <AnimatePresence>
        {(saying || typing) && (
          <motion.div key={saying ?? 'typing'} initial={{ opacity: 0, y: 6, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }}
            className="absolute bottom-full mb-1 max-w-[11rem] rounded-xl border-2 border-[#0b1a0f] bg-[#f4f9ef] px-2 py-1 font-ui text-xs leading-snug font-bold break-words text-zinc-950 shadow-[0_2px_0_#0b1a0f]"
            style={{ width: 'max-content' }}>
            {saying ?? <span aria-label={`${c.user.username} is typing`}>{[0, 1, 2].map((i) => <span key={i} style={{ animation: `dots 1s ${i * 0.18}s infinite` }}>●</span>)}</span>}
            <span className="absolute -bottom-[6px] left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-[#0b1a0f] bg-[#f4f9ef]" />
          </motion.div>
        )}
      </AnimatePresence>
      {dozing && !saying && !typing && (
        <span className="pointer-events-none absolute -top-2 right-0 font-arcade text-[9px] text-sky-100" aria-hidden>
          {[0, 1].map((i) => <span key={i} className="absolute" style={{ animation: `zzz 2.4s ${i * 1.2}s infinite`, opacity: 0 }}>z</span>)}
        </span>
      )}
      <Link to={`/profile/${c.user.username}`} title={`${c.user.username} · ${where}`} className={`block ${saying ? 'animate-bob' : ''}`}>
        <Critter species={look.species} skin={look.skin} hat={look.hat} pose={pose} scale={small ? 1.6 : 2.2} flip={!faceRight} walk={arriving} />
      </Link>
      <span className={`mt-0.5 max-w-[5.5rem] truncate rounded-full px-1.5 font-ui text-[10px] font-extrabold ${c.me ? 'bg-amber-300 text-zinc-950' : 'bg-zinc-950/70 text-zinc-100'}`}>
        {c.me ? 'You' : c.user.username}{c.problem ? ' 💻' : ''}
      </span>
    </motion.div>
  )
}

const plain = (s: string) => s.replace(/```[a-z]*\n?/gi, '').replace(/\*\*|\|\|/g, '').replace(/`/g, '')
const clip = (s: string, n = 70) => (s.length > n ? `${s.slice(0, n - 2)}…` : s)

/** SPEC §32 Chomp keeps the fire going: his mood follows how the crew is doing today; he says his lines out loud. */
function ChompSeat({ mood, saying, small }: { mood: ReturnType<typeof chompMood>; saying: string | null; small: boolean }) {
  return (
    <div className="absolute bottom-[21%] left-1/2 z-[4] flex -translate-x-1/2 flex-col items-center" data-chomp-seat={mood.pose} title={mood.label}>
      <AnimatePresence>
        {saying && (
          <motion.div key={saying} initial={{ opacity: 0, y: 6, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }}
            className="absolute bottom-full z-30 mb-1 max-w-[16rem] rounded-xl border-2 border-[#0b1a0f] bg-[#d9f7c8] px-2 py-1 font-ui text-xs leading-snug font-bold break-words text-zinc-950 shadow-[0_2px_0_#0b1a0f]"
            style={{ width: 'max-content' }}>
            🐊 {saying}
            <span className="absolute -bottom-[6px] left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-[#0b1a0f] bg-[#d9f7c8]" />
          </motion.div>
        )}
      </AnimatePresence>
      {mood.pose === 'sleep' && !saying && (
        <span className="pointer-events-none absolute -top-2 right-0 font-arcade text-[9px] text-sky-100" aria-hidden>
          {[0, 1].map((i) => <span key={i} className="absolute" style={{ animation: `zzz 2.4s ${i * 1.2}s infinite`, opacity: 0 }}>z</span>)}
        </span>
      )}
      <div className={saying ? 'animate-bob' : ''}><Chomp pose={saying ? 'happy' : mood.pose} scale={small ? 1 : 1.3} /></div>
      <span className="mt-0.5 rounded-full bg-croc-500/85 px-1.5 font-ui text-[10px] font-extrabold text-zinc-950">Chomp</span>
    </div>
  )
}

/**
 * SPEC §31 🔥 The campfire at the top of Swamp Chat: everyone online sits around the fire as their critter,
 * under the live Darwin sky. New messages pop up as speech bubbles; typers get dots; night owls doze off.
 */
export function Campfire({ messages, typers, chomp, className = '' }: {
  messages: ChatMessage[] | null
  typers: string[]
  /** Chomp's seat: today's solves (his mood) and his posts (what he says out loud) */
  chomp?: { solves: TodaySolve[]; posts: ChompPost[] }
  className?: string
}) {
  const { profile } = useAuth()
  const { online } = usePresence()
  const { byId } = useLeaderboard()
  const sky = useSky()
  const now = useNow(1000)
  const [small, setSmall] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640)
  useEffect(() => {
    const on = () => setSmall(window.innerWidth < 640)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])

  const campers = useMemo(() => {
    const seen = new Set<string>()
    const list: Camper[] = []
    if (profile?.username) {
      seen.add(profile.id)
      const mine = online.find((o) => o.user_id === profile.id)
      list.push({ id: profile.id, user: profile as Camper['user'], problem: mine?.problem_id, me: true })
    }
    for (const o of [...online].sort((a, b) => a.username.localeCompare(b.username))) {
      if (seen.has(o.user_id)) continue
      seen.add(o.user_id)
      const row = byId.get(o.user_id)
      list.push({ id: o.user_id, user: (row ?? { username: o.username }) as Camper['user'], problem: o.problem_id, me: false })
    }
    return list
  }, [online, profile, byId])

  // the latest thing each camper said in the last few seconds (live messages only)
  const saying = useMemo(() => {
    const m = new Map<string, string>()
    for (const msg of messages ?? []) {
      if (!msg.arrived || now - msg.arrived > SAY_MS || msg.deleted || msg.bot) continue
      const poll = parsePoll(msg.body)
      const text = msg.sticker ? `[${STICKERS[msg.sticker]?.label ?? 'sticker'}]` : poll ? `📊 ${poll.question}` : plain(msg.body ?? '')
      m.set(msg.user_id, clip(text))
    }
    return m
  }, [messages, now])
  // Chomp says his newest line: a fresh @chomp reply, or a post that just came due
  const chompSays = useMemo(() => {
    let best: { t: number; text: string } | null = null
    for (const msg of messages ?? []) {
      if (msg.bot && msg.arrived && now - msg.arrived <= SAY_MS && !msg.deleted && (!best || msg.arrived > best.t)) best = { t: msg.arrived, text: msg.body ?? '' }
    }
    for (const p of chomp?.posts ?? []) {
      const t = Date.parse(p.at)
      if (now - t >= 0 && now - t <= SAY_MS + 3000 && (!best || t > best.t)) best = { t, text: p.text }
    }
    return best ? clip(plain(best.text), 64) : null
  }, [messages, chomp?.posts, now])
  const lastSpoke = useMemo(() => {
    const m = new Map<string, number>()
    for (const msg of messages ?? []) if (!msg.bot) m.set(msg.user_id, Date.parse(msg.created_at))
    return m
  }, [messages])

  const night = sky.hour >= 23 || sky.hour < 5
  const seats = campers.slice(0, small ? 6 : MAX_SEATS)
  const extra = campers.length - seats.length
  const gap = small ? 15 : 11

  return (
    <div className={`relative overflow-hidden ${className}`} style={{ borderRadius: 16 }}>
      <div className="absolute inset-0"><SwampScene biome="billabong" croc={false} h={64} seed={11} caption className="h-full w-full" /></div>
      {/* the sandbank everyone sits on (pixel edge, sky-lit) */}
      <svg viewBox="0 0 100 10" preserveAspectRatio="none" shapeRendering="crispEdges" className="pointer-events-none absolute bottom-0 left-1/2 h-[16%] w-[86%] -translate-x-1/2" aria-hidden>
        <rect x={6} y={0} width={88} height={2} fill="#e0c48a" /><rect x={3} y={2} width={94} height={2} fill="#d4b277" />
        <rect x={0} y={4} width={100} height={6} fill="#c29d61" />
        <rect x={0} y={4} width={100} height={6} fill="#2a1a3a" opacity={sky.dark ? 0.45 : 0} />
      </svg>
      {/* firelight */}
      <div className="pointer-events-none absolute bottom-0 left-1/2 h-[120%] w-[70%] -translate-x-1/2"
        style={{ background: 'radial-gradient(ellipse at 50% 88%, #ffb34a 0%, #ff7a1c55 28%, transparent 62%)', animation: 'glow-pulse 2.4s ease-in-out infinite', ['--glow' as string]: sky.dark ? 0.75 : 0.32 }} />
      {sky.dark && <div className="pointer-events-none absolute inset-0 bg-[#060a1a]/25" />}
      {chomp && <ChompSeat mood={chompMood(chomp.solves, byId.size, now)} saying={chompSays} small={small} />}
      <div className="absolute bottom-[4%] left-1/2 z-[5] -translate-x-1/2"><FirePit big={!small} /></div>
      <AnimatePresence>
        {seats.map((c, i) => {
          const side = i % 2 === 0 ? 1 : -1 // even seats to the right of the fire
          const rank = Math.floor(i / 2) + 1
          const x = 50 + side * (rank * gap + 2)
          return (
            <CamperSprite key={c.id} c={c} x={x} faceRight={side < 0} small={small}
              saying={saying.get(c.id) ?? null} typing={typers.includes(c.id)}
              dozing={night && now - (lastSpoke.get(c.id) ?? 0) > 120_000} />
          )
        })}
      </AnimatePresence>
      <div className="absolute top-2 left-2 z-20 rounded-full bg-zinc-950/65 px-2.5 py-0.5 font-ui text-[11px] font-bold text-zinc-100">
        🔥 {campers.length <= 1 ? 'Just you by the fire. Say g\'day!' : `${campers.length} critters around the fire`}{extra > 0 ? ` (+${extra} round the back)` : ''}
      </div>
    </div>
  )
}
