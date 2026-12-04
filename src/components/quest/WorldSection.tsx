import { memo, useMemo, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import type { SideProgress } from '../../hooks/useSideQuests'
import type { BiomeId } from '../../lib/biomes'
import { bugName, bugPalette } from '../../lib/bugs'
import type { CrocLook } from '../../lib/cosmetics'
import { frame } from '../../lib/frame'
import { rng } from '../../lib/pixel'
import type { SideQuest } from '../../lib/problems'
import { propGrid, propPalette } from '../../lib/props'
import type { LevelState, WorldState } from '../../lib/questMap'
import { BASE_MP } from '../../lib/ranking'
import { themeOf, type WorldTheme } from '../../lib/worldThemes'
import { Critter, CritterAvatar } from '../pixel/Croc'
import { Arcade, Chip, PixelBar, PixelButton } from '../pixel/kit'
import { PixelIcon } from '../pixel/PixelIcon'
import { Sprite } from '../pixel/Sprite'
import { SwampScene } from '../pixel/SwampScene'
import { Ambient } from './Ambient'
import { GraceGlow } from './GraceGlow'
import { BugSprite } from './BugSprite'

export interface Pt { x: number; y: number }
const DIFF_TONE = { Easy: 'croc', Medium: 'mango', Hard: 'hibiscus' } as const

/** Duolingo-style vertical trail: one level per row, swaying left and right; the boss lair, then the warp gate. */
function sectionLayout(world: WorldState, W: number) {
  const small = W < 560
  const n = world.levels.length
  const cx = W / 2
  const A = Math.min(small ? W * 0.24 : W * 0.26, 230)
  const rowH = small ? 124 : 138
  const top = 90
  const phase = world.index * 1.3
  const pts: Pt[] = world.levels.map((l, i) =>
    l.boss ? { x: Math.round(cx), y: top + (n - 1) * rowH + 70 } : { x: Math.round(cx + A * Math.sin(i * 0.9 + phase)), y: top + i * rowH },
  )
  const gate = { x: Math.round(cx), y: pts[n - 1].y + 200 }
  const side = (p: Pt) => (p.x < cx ? 1 : -1)
  const clampX = (x: number) => Math.max(40, Math.min(W - 40, x))
  const sq = world.quest.sideQuests
  const chests = sq.map((q, j) => {
    const anchor = q.id.endsWith(':flawless') ? n - 1 : Math.max(0, Math.min(n - 2, Math.round(((j + 1) * (n - 1)) / sq.length) - 1))
    const p = pts[anchor]
    const off = anchor === n - 1 ? (small ? 110 : 190) : small ? 96 : 160
    return { q, anchor, at: { x: clampX(p.x + (anchor === n - 1 ? (j % 2 ? -off : off) : side(p) * off)), y: p.y - 8 } }
  })
  const b0 = pts[Math.min(1, n - 1)]
  const bonus = world.bonus.map((b, i) => ({ b, at: { x: clampX(b0.x + side(b0) * (small ? 88 : 150) + ((i % 3) - 1) * 46), y: b0.y + 40 + Math.floor(i / 3) * 50 } }))
  return { pts, gate, chests, bonus, H: gate.y + 130, small, cx, A, top, rowH, phase }
}

// ── scenery ─────────────────────────────────────────────────────────────────
const Props = memo(function Props({ theme, W, H, seed, avoid }: { theme: WorldTheme; W: number; H: number; seed: number; avoid: (x: number, y: number) => boolean }) {
  const pal = useMemo(() => propPalette(theme.colours), [theme])
  const items = useMemo(() => {
    const r = rng(seed)
    const out: { x: number; y: number; name: string; s: number; flip: boolean }[] = []
    const small = W < 560
    // big landmarks along the edges for depth…
    for (let y = 150, side = 0; y < H - 80; y += small ? 300 : 360, side++) {
      const x = side % 2 ? W * (0.04 + r() * 0.08) : W * (0.88 + r() * 0.08)
      out.push({ x, y, name: theme.props[Math.floor(r() * theme.props.length)], s: small ? 4 : 6 + Math.floor(r() * 2), flip: side % 2 === 1 })
    }
    // …and a scatter of smaller ones in between
    const n = Math.round(H / (small ? 46 : 34))
    for (let i = 0; i < n * 4 && out.length < n; i++) {
      const x = r() * W, y = 30 + r() * (H - 60)
      if (avoid(x, y)) continue
      out.push({ x, y, name: theme.props[Math.floor(r() * theme.props.length)], s: small ? 2.5 + Math.floor(r() * 2) : 3 + Math.floor(r() * 3), flip: r() < 0.5 })
    }
    return out.sort((a, b) => a.y - b.y)
  }, [theme, W, H, seed, avoid])
  return (
    <>
      {items.map((p, i) => (
        <span key={i} className="pointer-events-none absolute -translate-x-1/2 -translate-y-full" style={{ left: p.x, top: p.y }}>
          <Sprite grid={propGrid(p.name)} palette={pal} scale={p.s} flip={p.flip} />
        </span>
      ))}
    </>
  )
})

function Feature({ theme, W, H, pts, lay }: { theme: WorldTheme; W: number; H: number; pts: Pt[]; lay: ReturnType<typeof sectionLayout> }) {
  if (theme.feature === 'grid') {
    return (
      <svg className="pointer-events-none absolute inset-0" width={W} height={H} aria-hidden>
        <defs><pattern id={`g-${theme.accent}`} width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0V48" fill="none" stroke={theme.featureColor} strokeOpacity="0.16" strokeWidth="2" /></pattern></defs>
        <rect width={W} height={H} fill={`url(#g-${theme.accent})`} />
      </svg>
    )
  }
  if (theme.feature === 'sea') {
    return (
      <>
        <div className="pointer-events-none absolute inset-0 opacity-60" style={{ background: `repeating-linear-gradient(0deg, transparent 0 22px, ${theme.featureColor} 22px 24px)` }} aria-hidden />
        {pts.map((p, i) => (
          <span key={i} className="pointer-events-none absolute -translate-x-1/2" aria-hidden style={{ left: p.x, top: p.y - 52, width: i === pts.length - 1 ? 220 : 150, height: i === pts.length - 1 ? 74 : 54, borderRadius: '50%', background: '#e9d39a', boxShadow: `inset 0 -10px 0 #c9ab6a, 0 0 0 6px ${theme.featureColor}` }}>
            <span className="absolute inset-x-6 top-1 h-4 rounded-full" style={{ background: theme.colours.a, opacity: 0.85 }} />
          </span>
        ))}
      </>
    )
  }
  if (theme.feature === 'river' || theme.feature === 'lava') {
    const lava = theme.feature === 'lava'
    const d = Array.from({ length: Math.ceil(H / 40) + 1 }, (_, i) => {
      const y = i * 40
      const x = lay.cx - lay.A * 0.85 * Math.sin((y - lay.top) / lay.rowH * 0.9 + lay.phase)
      return `${i ? 'L' : 'M'}${Math.round(x)} ${y}`
    }).join(' ')
    return (
      <svg className="pointer-events-none absolute inset-0" width={W} height={H} aria-hidden>
        {lava && <path d={d} fill="none" stroke="#ff3d00" strokeOpacity="0.35" strokeWidth={lay.small ? 70 : 96} strokeLinejoin="round" style={{ filter: 'blur(10px)' }} />}
        <path d={d} fill="none" stroke={lava ? '#5a1a08' : '#00000040'} strokeWidth={lay.small ? 54 : 74} strokeLinejoin="round" />
        <path d={d} fill="none" stroke={theme.featureColor} strokeWidth={lay.small ? 44 : 62} strokeLinejoin="round" />
        <path className="flow" d={d} fill="none" stroke={lava ? '#ffd23f' : '#ffffff'} strokeOpacity={lava ? 0.7 : 0.35} strokeWidth={4} strokeDasharray="14 50" strokeLinejoin="round" />
      </svg>
    )
  }
  return null
}

/** Pixel shards flying out of a squashed Bug. */
function Boom({ at, colors, big }: { at: Pt; colors: string[]; big: boolean }) {
  const shards = useMemo(() => {
    const r = rng(Math.round(at.x * 31 + at.y))
    const n = big ? 36 : 20
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + r() * 0.5
      const d = (big ? 120 : 64) + r() * (big ? 90 : 50)
      return { dx: Math.cos(a) * d, dy: Math.sin(a) * d - 20, s: big ? 6 + r() * 8 : 4 + r() * 5, c: colors[i % colors.length], rot: r() * 360 }
    })
  }, [at, colors, big])
  return (
    <div className="pointer-events-none absolute z-30" style={{ left: at.x, top: at.y - (big ? 130 : 78) }} aria-hidden>
      {shards.map((s, i) => (
        <motion.span key={i} className="absolute block" style={{ width: s.s, height: s.s, background: s.c }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }} animate={{ x: s.dx, y: s.dy + 40, opacity: 0, rotate: s.rot }} transition={{ duration: big ? 1.3 : 0.9, ease: 'easeOut' }} />
      ))}
      <motion.span className="absolute -translate-x-1/2 font-arcade whitespace-nowrap text-amber-300 text-outline" style={{ fontSize: big ? 22 : 14 }}
        initial={{ y: -10, opacity: 0, scale: 0.6 }} animate={{ y: big ? -90 : -60, opacity: [0, 1, 1, 0], scale: 1 }} transition={{ duration: big ? 1.6 : 1.1 }}>
        {big ? 'BOSS DOWN!' : 'SQUASHED!'}
      </motion.span>
    </div>
  )
}

export interface PlayerState {
  /** level index, or 'gate' (walking into the warp gate) */
  at: number | 'gate'
  attack: boolean
  /** just warped in from the previous world */
  warp: boolean
}
/** SPEC §30 Visiting someone else's map: whose it is, and when they cleared each level. */
export interface Visitor { name: string; solvedAt: Map<string, string> }
/** A critter standing on a level: a friend on your map, or your ghost on theirs. */
export interface Pin { id: string; username: string; look: CrocLook; at: number; ghost?: boolean }

export interface Fx {
  hit: string | null
  boom: { id: string; boss: boolean } | null
  hp: number | null
  fresh: string | null
}

interface Props {
  world: WorldState
  W: number
  look: CrocLook
  side: SideProgress
  onClaim: (q: SideQuest) => Promise<string | null>
  player: PlayerState | null
  fx: Fx
  busy: boolean
  /** read-only: this is someone else's map */
  visitor?: Visitor
  /** friends on your map (or your ghost on theirs) */
  pins?: Pin[]
  /** a mate just picked in the finder: shown first and bounces */
  focus?: string | null
}

/** SPEC §28.3 One world on the journey. */
export const WorldSection = memo(function WorldSection({ world, W, look, side, onClaim, player, fx, busy, visitor, pins = [], focus = null }: Props) {
  const reduce = useReducedMotion()
  const theme = themeOf(world.quest.id)
  const lay = useMemo(() => sectionLayout(world, W), [world, W])
  const { pts, gate, chests, bonus, H, small } = lay
  const [selected, setSelected] = useState<string | null>(null)
  const [chestOpen, setChestOpen] = useState<string | null>(null)
  const [shake, setShake] = useState<string | null>(null)
  const avoid = useMemo(() => (x: number, y: number) =>
    pts.some((p) => Math.abs(p.x - x) < (small ? 70 : 110) && Math.abs(p.y - y) < 90) ||
    chests.some((c) => Math.abs(c.at.x - x) < 60 && Math.abs(c.at.y - y) < 70) ||
    bonus.some((b) => Math.abs(b.at.x - x) < 50 && Math.abs(b.at.y - y) < 60) ||
    (Math.abs(gate.x - x) < 110 && Math.abs(gate.y - y) < 130), [pts, chests, bonus, gate, small])

  const trail = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y - 36}`).join(' ') + ` L${gate.x} ${gate.y - 40}`
  const colors = Object.values(bugPalette(world.quest.id)).slice(0, 3)
  const sel = world.levels.find((l) => l.id === selected)
  const chestSel = chests.find((c) => c.q.id === chestOpen)
  const claimedSide = world.quest.sideQuests.filter((q) => side[q.id]?.claimed).length

  // player position (standing beside the level's platform)
  const at = player ? (player.at === 'gate' ? { x: gate.x, y: gate.y + 10 } : pts[player.at]) : null
  const pPos = at ? { x: at.x - (small ? 74 : 92) - (player?.at !== 'gate' && world.levels[player!.at as number]?.boss ? 18 : 0), y: at.y - (small ? 84 : 104) } : null
  const posKey = pPos ? `${pPos.x},${pPos.y}` : ''
  const [leg, setLeg] = useState({ key: posKey, from: pPos, to: pPos, left: false })
  if (pPos && leg.key !== posKey) {
    const dx = leg.to ? pPos.x - leg.to.x : 0
    setLeg({ key: posKey, from: leg.to ?? pPos, to: pPos, left: Math.abs(dx) > 2 ? dx < 0 : leg.left })
  }
  const travel = reduce || !leg.from || !leg.to ? 0 : Math.min(2.4, Math.max(0.3, Math.hypot(leg.to.x - leg.from.x, leg.to.y - leg.from.y) / 160))
  const [walking, setWalking] = useState(false)

  return (
    <section id={`world-${world.quest.id}`} data-world={world.quest.id} className="world-section relative overflow-hidden rounded-3xl"
      style={{ containIntrinsicSize: `auto ${H + 176}px`, ...frame({ edge: '#050b07', fill: theme.bg[1] }, 3, '#050b07') } as CSSProperties}>
      {/* title card */}
      <SwampScene className="h-44" biome={world.quest.biome as BiomeId} croc={false} seed={world.index + 3}>
        <div className="flex h-full items-end justify-between gap-3 p-3 sm:p-5">
          <div className="min-w-0">
            <Arcade className="text-[11px] text-amber-300 text-outline sm:text-xs">WORLD {world.index + 1}</Arcade>
            <h2 className="truncate font-display text-3xl text-white text-outline sm:text-5xl">{world.quest.emoji} {world.quest.name}</h2>
            <p className="font-ui text-xs font-bold text-white text-outline sm:text-sm">{world.quest.tagline}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span className="rounded-full bg-zinc-950/75 px-2.5 py-0.5 font-ui text-[11px] font-bold text-zinc-100">⚔️ Main quest {world.done}/{world.total}{world.cleared ? ' 👑' : ''}</span>
            <span className="rounded-full bg-zinc-950/75 px-2.5 py-0.5 font-ui text-[11px] font-bold text-amber-200">🧰 Side quests {claimedSide}/{world.quest.sideQuests.length}</span>
            <PixelBar className="w-36 sm:w-44" value={world.done / world.total} height={7} />
          </div>
        </div>
      </SwampScene>

      {/* the land */}
      <div className="relative" style={{ height: H, background: `linear-gradient(180deg, ${theme.bg[0]}, ${theme.bg[1]} 45%, ${theme.bg[2]})`, filter: world.unlocked ? undefined : 'saturate(0.55) brightness(0.8)' }}>
        <div className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8' shape-rendering='crispEdges'%3E%3Crect width='2' height='2' fill='%23000' fill-opacity='.18'/%3E%3Crect x='4' y='4' width='2' height='2' fill='%23fff' fill-opacity='.05'/%3E%3C/svg%3E\")" }} />
        <Feature theme={theme} W={W} H={H} pts={pts} lay={lay} />
        <Props theme={theme} W={W} H={H} seed={world.index * 131 + 7} avoid={avoid} />
        <Ambient kind={theme.ambient} color={theme.ambientColor} W={W} H={H} seed={world.index * 17 + 1} />

        {/* trail + side paths */}
        <svg className="pointer-events-none absolute inset-0" width={W} height={H} aria-hidden>
          <path d={trail} fill="none" stroke="#00000066" strokeWidth={18} strokeLinejoin="round" strokeLinecap="round" />
          <path d={trail} fill="none" stroke={theme.trail} strokeOpacity={0.55} strokeWidth={9} strokeDasharray="12 10" strokeLinejoin="round" />
          {pts.slice(1).map((p, i) => world.levels[i].solved && world.levels[i + 1].open ? (
            <line key={i} x1={pts[i].x} y1={pts[i].y - 36} x2={p.x} y2={p.y - 36} stroke="#ffd23f" strokeWidth={9} strokeDasharray="12 10" />
          ) : null)}
          {chests.map((c) => <line key={c.q.id} x1={pts[c.anchor].x} y1={pts[c.anchor].y - 36} x2={c.at.x} y2={c.at.y - 22} stroke={theme.trail} strokeOpacity={0.4} strokeWidth={5} strokeDasharray="4 8" />)}
        </svg>

        {/* warp gate */}
        <WarpGate at={gate} world={world} theme={theme} />

        {/* side quest chests */}
        {chests.map((c) => {
          const st = side[c.q.id]
          const done = (st?.progress ?? 0) >= c.q.need
          return (
            <button key={c.q.id} type="button" onClick={() => { setSelected(null); setChestOpen(chestOpen === c.q.id ? null : c.q.id) }}
              className="absolute z-10 flex -translate-x-1/2 -translate-y-full flex-col items-center" style={{ left: c.at.x, top: c.at.y }} aria-label={`Side quest: ${c.q.title}`}>
              {done && !st?.claimed && <span className="mb-0.5 font-arcade text-[10px] text-amber-300 text-outline chest-shine">!</span>}
              <span className={done && !st?.claimed ? 'chest-shine' : ''}><Chest open={!!st?.claimed} glow={done && !st?.claimed} /></span>
              <span className="mt-0.5 max-w-[7rem] truncate font-ui text-[10px] font-bold text-amber-100 text-outline">{c.q.emoji} {c.q.title}</span>
              <span className="font-ui text-[10px] font-bold text-white text-outline">{st?.claimed ? 'Claimed' : `${Math.min(st?.progress ?? 0, c.q.need)}/${c.q.need}`}</span>
            </button>
          )
        })}

        {/* ? blocks */}
        {bonus.map(({ b, at: p }) => (
          <Link key={b.id} to={`/problem/${b.id}`} title={`Bonus: ${b.problem.title} (${b.problem.difficulty})${visitor ? (b.solved ? ` · ${visitor.name} solved it` : ` · ${visitor.name} hasn't solved it`) : ''}`} className={`px-press absolute z-10 flex h-10 w-10 -translate-x-1/2 -translate-y-full items-center justify-center ${b.solved ? '' : 'block-bob'}`}
            style={{ left: p.x, top: p.y, ...frame(b.solved ? { edge: '#5a3a08', fill: '#8a6a2a', light: '#a5843d' } : { edge: '#6b4507', fill: '#ffc53d', light: '#ffe08a', dark: '#f5a623' }, 2, '#3a2604', 8) }}>
            {b.solved ? <PixelIcon name="coin" size={22} /> : <span className="font-arcade text-sm text-[#5a3a08]">?</span>}
          </Link>
        ))}

        {/* levels */}
        {world.levels.map((l) => (
          <LevelNode key={l.id} l={l} at={pts[l.index]} world={world} theme={theme} small={small}
            current={!!player && !busy && player.at === l.index && !l.solved}
            hit={fx.hit === l.id} gone={fx.boom?.id === l.id} hp={l.boss && fx.hp !== null ? fx.hp : null}
            fresh={fx.fresh === l.id} shaking={shake === l.id}
            onClick={() => {
              setChestOpen(null)
              if (!l.open && !l.solved) {
                setShake(l.id)
                setTimeout(() => setShake(null), 450)
              }
              setSelected(selected === l.id ? null : l.id)
            }} />
        ))}

        {fx.boom && pts[world.levels.findIndex((l) => l.id === fx.boom!.id)] && (
          <Boom key={fx.boom.id} at={pts[world.levels.findIndex((l) => l.id === fx.boom!.id)]} colors={colors} big={fx.boom.boss} />
        )}

        {/* friends on your map / your ghost on theirs */}
        <Pins pins={pins} pts={pts} small={small} levels={world.levels.length} focus={focus} />

        {/* you (or, when visiting, them) */}
        {pPos && (
          <motion.div className="pointer-events-none absolute z-20" initial={player?.warp ? { left: pPos.x, top: pPos.y, scale: 0, rotate: -180 } : false}
            animate={{ left: pPos.x + (player?.attack ? (small ? 26 : 34) : 0), top: pPos.y, scale: player?.at === 'gate' ? 0.2 : 1, rotate: player?.at === 'gate' ? 360 : 0 }}
            transition={player?.attack ? { duration: 0.12 } : { duration: player?.warp ? 0.7 : travel, ease: player?.warp ? 'backOut' : 'linear' }}
            onAnimationStart={() => !player?.attack && travel > 0.3 && setWalking(true)} onAnimationComplete={() => setWalking(false)}>
            <span className="relative block">
              {player?.at !== 'gate' && <GraceGlow w={small ? 60 : 84} />}
              <span className="relative block"><Critter species={look.species} skin={look.skin} hat={look.hat} pose="happy" scale={small ? 1.5 : 2} walk={walking} chomping={!!player?.attack} flip={leg.left} /></span>
            </span>
          </motion.div>
        )}

        <AnimatePresence>
          {sel && !busy && <LevelCard key={sel.id} l={sel} world={world} at={pts[sel.index]} W={W} onClose={() => setSelected(null)} visitor={visitor} here={!!player && player.at === sel.index} />}
          {chestSel && !busy && <ChestCard key={chestSel.q.id} q={chestSel.q} st={side[chestSel.q.id]} at={chestSel.at} W={W} onClaim={onClaim} onClose={() => setChestOpen(null)} visitor={visitor} />}
        </AnimatePresence>

        {!world.unlocked && (
          <div className="sticky top-24 z-30 mx-auto mt-6 w-fit rounded-2xl bg-zinc-950/85 px-4 py-2 text-center font-ui text-sm font-bold text-zinc-100">
            🔒 Conquer {world.needs.join(' and ')} to open {world.quest.name}
          </div>
        )}
      </div>
    </section>
  )
})

function Chest({ open, glow }: { open: boolean; glow: boolean }) {
  return (
    <span className="relative block h-9 w-11" aria-hidden style={{ filter: glow ? 'drop-shadow(0 0 8px #ffd23f)' : undefined }}>
      <span className="absolute inset-x-0 bottom-0 h-5 rounded-b-md border-2 border-[#2a1406] bg-[#8a4a1a]" />
      <span className="absolute inset-x-0 bottom-[14px] h-1 bg-[#ffd23f]" />
      <span className="absolute bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 bg-[#ffd23f]" />
      <span className={`absolute inset-x-0 h-4 rounded-t-lg border-2 border-[#2a1406] bg-[#a85a22] transition ${open ? 'bottom-[22px] -rotate-12' : 'bottom-[18px]'}`} />
      {open && <span className="absolute inset-x-2 bottom-[16px] h-2 bg-[#ffe9a8]" />}
    </span>
  )
}

function WarpGate({ at, world, theme }: { at: Pt; world: WorldState; theme: WorldTheme }) {
  const last = world.index === 17
  return (
    <div className="absolute z-10 flex -translate-x-1/2 -translate-y-full flex-col items-center" style={{ left: at.x, top: at.y }}>
      <span className="relative block h-28 w-24 overflow-hidden rounded-t-[48px] border-[6px] border-[#3a3530] bg-[#0b0f12]" style={{ boxShadow: 'inset 0 0 0 3px #6a645c' }}>
        <span className={`absolute -inset-6 ${world.cleared ? 'portal-spin' : ''}`} style={{ background: world.cleared ? `conic-gradient(${theme.accent}, #9b6bff, ${theme.featureColor === '#000' ? '#3fd9c8' : theme.featureColor}, ${theme.accent})` : 'repeating-linear-gradient(45deg, #1a2128 0 8px, #11161b 8px 16px)', opacity: world.cleared ? 0.9 : 1 }} />
        {!world.cleared && <span className="absolute inset-0 flex items-center justify-center"><PixelIcon name="lock" size={26} /></span>}
      </span>
      <span className="h-3 w-32 rounded-full bg-[#3a3530]" />
      <span className="mt-1 max-w-[14rem] text-center font-ui text-xs font-bold text-white text-outline">
        {last ? (world.cleared ? '👑 The end of the trail. You are interview-ready!' : 'Beat the final boss to finish the trail') : world.cleared ? 'Warp gate open ↓' : 'Beat the boss to open the warp gate'}
      </span>
    </div>
  )
}

function LevelNode({ l, at, world, theme, small, current, hit, gone, hp, fresh, shaking, onClick }: {
  l: LevelState; at: Pt; world: WorldState; theme: WorldTheme; small: boolean; current: boolean; hit: boolean; gone: boolean; hp: number | null; fresh: boolean; shaking: boolean; onClick: () => void
}) {
  const boss = l.boss
  const pad = boss ? (small ? 84 : 110) : small ? 56 : 66
  const code = boss ? 'BOSS' : `${world.index + 1}-${l.index + 1}`
  const face = l.solved ? { edge: '#6b4507', fill: '#ffc53d', light: '#ffe08a', dark: '#f5a623' } : l.open ? { edge: '#0b1a0f', fill: theme.colours.c, light: theme.colours.e } : { edge: '#05080a', fill: '#1a2128', light: '#222b33' }
  return (
    <motion.div id={`lvl-${l.id}`} className="absolute z-10 flex -translate-x-1/2 -translate-y-full flex-col items-center" style={{ left: at.x, top: at.y }}
      animate={shaking ? { x: [0, -6, 6, -4, 4, 0] } : fresh ? { scale: [0.6, 1.18, 1] } : { x: 0, scale: 1 }} transition={{ duration: shaking ? 0.4 : 0.6 }}>
      {hp !== null && (
        <div className="mb-1 h-2.5 w-24 overflow-hidden rounded-full border-2 border-zinc-950 bg-zinc-950" aria-hidden>
          <motion.div className="h-full bg-rose-500" animate={{ width: `${hp * 100}%` }} transition={{ duration: 0.3 }} />
        </div>
      )}
      {boss && <span className="mb-1 font-arcade text-[10px] text-hibiscus-300 text-outline">{world.quest.bossName.toUpperCase()}</span>}
      <button type="button" onClick={onClick} className="relative flex flex-col items-center" aria-label={`${code}: ${l.problem.title}${l.solved ? ' (cleared)' : l.open ? '' : ' (locked)'}`}>
        <span className="relative flex items-end justify-center" style={{ height: boss ? (small ? 90 : 120) : small ? 46 : 58 }}>
          {l.solved && !gone ? (
            <motion.span animate={{ y: [0, -3, 0] }} transition={{ duration: 2, repeat: Infinity }} className="mb-1">
              <PixelIcon name={boss ? 'crown' : 'check'} size={boss ? 44 : 30} />
            </motion.span>
          ) : (
            <AnimatePresence>
              {!gone && (
                <motion.span exit={{ scale: 0, opacity: 0 }} transition={{ duration: 0.2 }}>
                  <BugSprite id={l.id} world={world.quest.id} boss={boss} scale={boss ? (small ? 3.8 : 5) : small ? 3 : 3.8} dim={!l.open} hit={hit} />
                </motion.span>
              )}
            </AnimatePresence>
          )}
          {!l.open && !l.solved && <span className="absolute -right-2 bottom-0"><PixelIcon name="lock" size={18} /></span>}
          {fresh && <span className="absolute -top-3 -right-6 rounded-full bg-amber-300 px-1.5 font-arcade text-[9px] text-zinc-950">NEW!</span>}
        </span>
        <span className={`mt-0.5 block rounded-[50%] ${current ? 'node-pulse' : ''}`} style={{ width: pad, height: pad * 0.34, ...frame(face, 2, '#050b07', 999) }} />
      </button>
      <span className={`pointer-events-none mt-1 max-w-[10rem] text-center font-ui text-[11px] leading-tight font-bold text-outline ${l.open || l.solved ? 'text-white' : 'text-zinc-300'}`}>
        <span className="font-arcade text-[9px]" style={{ color: boss ? 'var(--color-hibiscus-300)' : theme.accent }}>{code}</span>
        <span className="block truncate">{l.problem.title}</span>
      </span>
    </motion.div>
  )
}

const cardStyle = (at: Pt, W: number) => ({ left: Math.min(Math.max(8, at.x - 140), W - 288), top: at.y + 30, ...frame({ edge: '#0b1a0f', fill: 'var(--color-zinc-900)', light: 'var(--color-zinc-800)' }, 2, '#050b07') })

function LevelCard({ l, world, at, W, onClose, visitor, here }: { l: LevelState; world: WorldState; at: Pt; W: number; onClose: () => void; visitor?: Visitor; here?: boolean }) {
  const base = Math.round(BASE_MP[l.problem.difficulty] * (l.boss ? 1.5 : 1))
  return (
    <motion.div className="absolute z-40 w-[280px] p-3" style={cardStyle(at, W)} initial={{ opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.96 }} transition={{ duration: 0.15 }}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-arcade text-[9px] text-amber-300">{l.boss ? `WORLD ${world.index + 1} BOSS` : `MAIN QUEST ${world.index + 1}-${l.index + 1}`}</p>
          <p className="font-ui text-base leading-tight font-extrabold">{l.problem.title}</p>
          <p className="mt-0.5 text-xs text-zinc-300">{l.boss ? `👑 ${world.quest.bossName}` : `🐛 ${bugName(l.id)}`} guards this one.</p>
        </div>
        <button onClick={onClose} className="font-ui text-zinc-400 hover:text-white" aria-label="Close">✕</button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Chip tone={DIFF_TONE[l.problem.difficulty]}>{l.problem.difficulty}</Chip>
        <Chip tone="stone">{base} MP base{l.boss ? ' · boss ×1.5' : ''}</Chip>
        {l.solved && <Chip tone="croc">✓ Squashed</Chip>}
      </div>
      {visitor ? (
        <>
          <p className="mt-3 rounded-lg bg-zinc-950/70 px-2 py-1.5 font-ui text-sm text-zinc-100">
            {l.solved
              ? <>⭐ <b>{visitor.name}</b> cleared this{visitor.solvedAt.get(l.id) ? ` on ${new Date(visitor.solvedAt.get(l.id)!).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}.</>
              : here ? <>📍 <b>{visitor.name}</b> is fighting this one right now.</>
              : l.open ? <>🐛 Open for <b>{visitor.name}</b>, not beaten yet.</>
              : <>🔒 <b>{visitor.name}</b> hasn't reached this yet.</>}
          </p>
          <PixelButton className="mt-2" block size="sm" tone="stone" icon="sword" to={`/problem/${l.id}`}>Try it yourself</PixelButton>
        </>
      ) : l.open || l.solved ? (
        <PixelButton className="mt-3" block tone={l.boss ? 'hibiscus' : 'mango'} icon="sword" to={`/problem/${l.id}`}>{l.solved ? 'Fight again' : l.boss ? 'Face the boss' : 'Fight!'}</PixelButton>
      ) : (
        <p className="mt-3 text-sm text-zinc-300">🔒 {!world.unlocked ? `Conquer ${world.needs.join(' and ')} to open this world.` : l.boss ? 'Squash every Bug in this world to reach the boss.' : 'Clear the level before this one first.'}</p>
      )}
    </motion.div>
  )
}

function ChestCard({ q, st, at, W, onClaim, onClose, visitor }: { q: SideQuest; st?: { progress: number; claimed: boolean }; at: Pt; W: number; onClaim: (q: SideQuest) => Promise<string | null>; onClose: () => void; visitor?: Visitor }) {
  const progress = Math.min(st?.progress ?? 0, q.need)
  const done = progress >= q.need
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <motion.div className="absolute z-40 w-[280px] p-3" style={cardStyle(at, W)} initial={{ opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.96 }} transition={{ duration: 0.15 }}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-arcade text-[9px] text-amber-300">{visitor ? `${visitor.name.toUpperCase()}'S SIDE QUEST` : 'SIDE QUEST'}</p>
          <p className="font-ui text-base leading-tight font-extrabold">{q.emoji} {q.title}</p>
          <p className="mt-0.5 text-sm text-zinc-300">{q.text}</p>
        </div>
        <button onClick={onClose} className="font-ui text-zinc-400 hover:text-white" aria-label="Close">✕</button>
      </div>
      <PixelBar className="mt-2" value={progress / q.need} height={8} label={`${progress}/${q.need}`} />
      <div className="mt-2 flex flex-wrap gap-1.5"><Chip tone="mango">+{q.coins} 🪙</Chip><Chip tone="violet">+{q.xp} XP</Chip></div>
      {visitor ? (
        <p className="mt-2 font-ui text-sm text-zinc-300">{st?.claimed ? `✓ ${visitor.name} opened this chest.` : done ? `${visitor.name} has earned it but hasn't opened it yet.` : `${visitor.name} is working on it.`}</p>
      ) : st?.claimed ? (
        <p className="mt-2 font-ui text-sm font-bold text-croc-300">✓ Claimed. Spend coins in the Trading Post.</p>
      ) : done ? (
        <PixelButton className="mt-3" block tone="mango" icon="chest" disabled={busy} onClick={async () => { setBusy(true); setMsg(await onClaim(q)); setBusy(false) }}>Open the chest!</PixelButton>
      ) : (
        <p className="mt-2 text-xs text-zinc-400">Optional. Coins buy hats, skins, themes and power-ups in the Trading Post.</p>
      )}
      {msg && <p className="mt-2 text-xs text-rose-300">{msg}</p>}
    </motion.div>
  )
}

/** Friends standing on their current level (tap to visit their map), or your ghost on someone else's map. */
function Pins({ pins, pts, small, levels, focus }: { pins: Pin[]; pts: Pt[]; small: boolean; levels: number; focus: string | null }) {
  const byLevel = new Map<number, Pin[]>()
  for (const p of pins) if (p.at >= 0 && p.at < levels) (byLevel.get(p.at) ?? byLevel.set(p.at, []).get(p.at)!).push(p)
  // the mate you just looked for always makes the cut
  for (const ps of byLevel.values()) ps.sort((a, b) => Number(b.id === focus) - Number(a.id === focus))
  const size = small ? 30 : 38
  return (
    <>
      {[...byLevel].map(([i, ps]) => {
        const at = pts[i]
        const shown = ps.slice(0, 3)
        return (
          <div key={i} data-pins={ps.map((p) => p.id).join(' ')} className="absolute z-[15] flex items-end gap-0.5" style={{ left: at.x + (small ? 40 : 56), top: at.y - (small ? 74 : 86) }}>
            {shown.map((p) => {
              const body = (
                <>
                  <span className="relative block">
                    {!p.ghost && <GraceGlow w={size + 4} motes={4} phase={(p.id.charCodeAt(0) % 9) * 0.33} />}
                    <span className={`relative block ${p.ghost ? 'opacity-55 grayscale-[30%]' : p.id === focus ? 'pin-found' : 'animate-bob'}`} style={{ animationDelay: p.id === focus ? undefined : `${(p.id.charCodeAt(0) % 7) * 0.2}s` }}>
                      <CritterAvatar species={p.look.species} skin={p.look.skin} hat={p.look.hat} size={size} bg="transparent" ring="transparent" pose={p.ghost ? 'wink' : p.id === focus ? 'happy' : 'idle'} />
                    </span>
                  </span>
                  <span className={`relative -mt-0.5 max-w-[4.5rem] truncate rounded-full px-1.5 font-ui text-[10px] leading-4 font-bold ${p.id === focus ? 'bg-amber-300 text-zinc-950' : p.ghost ? 'border border-dashed border-amber-300 bg-zinc-950/80 text-amber-200' : 'bg-zinc-950/80 text-zinc-100'}`}>{p.username}</span>
                </>
              )
              return p.ghost ? (
                <span key={p.id} className="flex flex-col items-center" title="You'd be standing here on your own map">{body}</span>
              ) : (
                <Link key={p.id} to={`/quest/${p.username}`} className="flex flex-col items-center transition hover:-translate-y-0.5" title={`${p.username} is here. Tap to visit their map`} aria-label={`${p.username} is on this level. Visit their map`}>{body}</Link>
              )
            })}
            {ps.length > 3 && <span className="mb-4 rounded-full bg-zinc-950/80 px-1.5 font-ui text-[10px] font-bold text-zinc-200">+{ps.length - 3}</span>}
          </div>
        )
      })}
    </>
  )
}
