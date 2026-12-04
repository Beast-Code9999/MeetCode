import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import confetti from 'canvas-confetti'
import type { SideProgress } from '../../hooks/useSideQuests'
import { bugPalette } from '../../lib/bugs'
import type { CrocLook } from '../../lib/cosmetics'
import { frame } from '../../lib/frame'
import type { SideQuest } from '../../lib/problems'
import { currentLevel, currentWorld, worldOf, worldStates, type WorldState } from '../../lib/questMap'
import { play } from '../../lib/sfx'
import { Arcade, Chip, PixelButton } from '../pixel/kit'
import { WorldSection, type Fx, type Pin, type PlayerState, type Visitor } from './WorldSection'
import { WorldStrip } from './WorldStrip'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const NO_FX: Fx = { hit: null, boom: null, hp: null, fresh: null }
const scrollToId = (id: string, smooth = true, block: ScrollLogicalPosition = 'center') =>
  document.getElementById(id)?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block })

interface Props {
  worlds: WorldState[]
  /** solved set as currently displayed (pending kills not yet celebrated) */
  displaySolved: Set<string>
  /** kills to celebrate, in order */
  queue: string[]
  onShown: (id: string) => void
  /** the level whose victory screen was just shown on the problem page (skip the fight, go straight to the march) */
  victoryId: string | null
  look: CrocLook
  side: SideProgress
  onClaim: (q: SideQuest) => Promise<string | null>
  /** SPEC §30 read-only: someone else's map */
  visitor?: Visitor
  /** critters standing on the map (friends, or your ghost), by world id */
  pins?: (Pin & { world: string })[]
  /** a mate picked in the finder (their pin bounces) */
  focus?: string | null
  /** shown above the world strip, inside the same sticky bar (the visitor banner) */
  header?: React.ReactNode
}

const NO_PINS: (Pin & { world: string })[] = []

/** SPEC §28.3 The whole quest journey: 18 worlds stacked vertically, Duolingo-style. */
export function Journey({ worlds, displaySolved, queue, onShown, victoryId, look, side, onClaim, visitor, pins = NO_PINS, focus = null, header }: Props) {
  const reduce = useReducedMotion()
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(900)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    setW(el.clientWidth)
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // where the critter stands: your current world + level, unless a celebration moves it
  const cw = currentWorld(worlds)
  const here = currentLevel(cw)
  const [override, setOverride] = useState<{ world: string; at: number | 'gate' } | null>(null)
  const [attack, setAttack] = useState(false)
  const [fx, setFx] = useState<{ world: string; fx: Fx } | null>(null)
  const [clear, setClear] = useState<{ world: WorldState; opened: WorldState[] } | null>(null)
  const onward = useRef<() => void>(() => {})
  const player = override ?? { world: cw.quest.id, at: here?.index ?? 0 }

  // warp-in animation whenever the critter changes world
  const [seenWorld, setSeenWorld] = useState(player.world)
  const [warp, setWarp] = useState(false)
  if (seenWorld !== player.world) {
    setSeenWorld(player.world)
    setWarp(true)
  }
  useEffect(() => {
    if (!warp) return
    const t = setTimeout(() => setWarp(false), 900)
    return () => clearTimeout(t)
  }, [warp])

  // world in view (for the sticky strip)
  const [inView, setInView] = useState(cw.quest.id)
  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setInView((e.target as HTMLElement).dataset.world!)
    }, { rootMargin: '-45% 0px -50% 0px' })
    document.querySelectorAll('[data-world]').forEach((el) => el.tagName === 'SECTION' && io.observe(el))
    return () => io.disconnect()
  }, [W])

  // first arrival: glide to where you are
  const arrived = useRef(false)
  useEffect(() => {
    if (arrived.current || queue.length) return
    arrived.current = true
    const t = setTimeout(() => here && scrollToId(`lvl-${here.id}`, !reduce), 350)
    return () => clearTimeout(t)
  }, [queue.length, here, reduce])

  // ── the victory march
  const active = queue[0]
  const running = useRef<string | null>(null)
  useEffect(() => {
    if (!active || running.current === active) return
    running.current = active
    const quest = worldOf(active)
    const ws = worlds.find((w) => w.quest.id === quest?.id)
    const lvl = ws?.levels.find((l) => l.id === active)
    if (!ws || !lvl) {
      onShown(active)
      return
    }
    const fast = reduce
    const fromVictory = victoryId === active
    ;(async () => {
      arrived.current = true
      setOverride({ world: ws.quest.id, at: lvl.index })
      scrollToId(`lvl-${active}`, !fast)
      await sleep(fast ? 50 : 1100)
      const set = (f: Partial<Fx>) => setFx((cur) => ({ world: ws.quest.id, fx: { ...(cur?.world === ws.quest.id ? cur.fx : NO_FX), ...f } }))
      if (!fromVictory) {
        const hits = lvl.boss ? 3 : 1
        for (let i = 0; i < hits; i++) {
          setAttack(true)
          play('chomp', 0.4)
          await sleep(fast ? 0 : 260)
          set({ hit: active, hp: lvl.boss ? 1 - (i + 1) / hits : null })
          if (lvl.boss) play('powerup_hit', 0.4)
          await sleep(fast ? 0 : 320)
          set({ hit: null })
          setAttack(false)
          await sleep(fast ? 0 : 160)
        }
      }
      set({ boom: { id: active, boss: lvl.boss }, hit: null })
      play(lvl.boss ? 'ko' : 'coin', 0.5)
      await sleep(fast ? 50 : lvl.boss ? 1300 : 850)
      if (lvl.boss) {
        // into the warp gate…
        setOverride({ world: ws.quest.id, at: 'gate' })
        scrollToId(`world-${ws.quest.id}`, !fast, 'end')
        await sleep(fast ? 50 : 1300)
        const after = worldStates(new Set([...displaySolved, active]))
        const opened = after.filter((w, i) => w.unlocked && !worlds[i].unlocked)
        play('evolve', 0.5)
        if (!fast) confetti({ particleCount: 180, spread: 110, origin: { y: 0.45 }, zIndex: 9999, colors: Object.values(bugPalette(ws.quest.id)).slice(0, 4) })
        setClear({ world: ws, opened })
        await new Promise<void>((res) => (onward.current = res))
        setClear(null)
        setFx(null)
        setOverride(null)
        onShown(active)
        // …and out the other side
        if (opened[0]) setTimeout(() => scrollToId(`world-${opened[0].quest.id}`, !fast, 'start'), 80)
        return
      }
      const next = ws.levels[lvl.index + 1]
      setFx(next ? { world: ws.quest.id, fx: { ...NO_FX, fresh: next.id } } : null)
      setOverride(null)
      onShown(active)
      if (next) {
        setTimeout(() => scrollToId(`lvl-${next.id}`, !fast), 120)
        setTimeout(() => setFx((f) => (f?.fx.fresh === next.id ? null : f)), 2400)
      }
    })()
  }, [active]) // eslint-disable-line react-hooks/exhaustive-deps

  const busy = !!active
  const pinsBy = useMemo(() => {
    const m = new Map<string, Pin[]>()
    for (const p of pins) (m.get(p.world) ?? m.set(p.world, []).get(p.world)!).push(p)
    return m
  }, [pins])
  const playerState = (w: WorldState): PlayerState | null =>
    player.world === w.quest.id ? { at: player.at, attack, warp: warp && !override } : null

  return (
    <div ref={box} className="relative space-y-5">
      <div className="sticky top-14 z-40 -mx-1 rounded-2xl bg-zinc-950/85 px-1 backdrop-blur-sm">
        {header}
        <WorldStrip worlds={worlds} selected={inView} onSelect={(id) => scrollToId(`world-${id}`, !reduce, 'start')} />
      </div>
      {worlds.map((w, i) => (
        <div key={w.quest.id}>
          <WorldSection world={w} W={W} look={look} side={side} onClaim={onClaim} player={playerState(w)} fx={fx?.world === w.quest.id ? fx.fx : NO_FX} busy={busy} visitor={visitor} pins={pinsBy.get(w.quest.id)} focus={focus} />
          {i < worlds.length - 1 && (
            <div className="flex h-14 items-center justify-center" aria-hidden>
              <span className="h-full w-2 rounded-full" style={{ background: w.cleared ? 'repeating-linear-gradient(#ffd23f 0 10px, transparent 10px 18px)' : 'repeating-linear-gradient(var(--color-zinc-600) 0 10px, transparent 10px 18px)' }} />
            </div>
          )}
        </div>
      ))}
      <button onClick={() => here && scrollToId(`lvl-${here.id}`, !reduce)} className="px-press fixed right-4 bottom-24 z-40 flex items-center gap-1 px-3 py-2 font-ui text-sm font-extrabold md:bottom-6"
        style={frame({ edge: '#6b4507', fill: '#ffc53d', light: '#ffe08a', dark: '#f5a623' }, 2, '#3a2604')}>
        <span aria-hidden>📍</span><span className="text-[#2a1a02]">{visitor ? visitor.name : 'Me'}</span>
      </button>

      <AnimatePresence>
        {clear && (
          <motion.div className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/75 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="w-full max-w-md p-5 text-center" style={frame({ edge: '#6b4507', fill: '#2a1d0c', light: '#3a2a0e' }, 3, '#050b07')}
              initial={{ scale: 0.6, rotate: -4 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 12 }}>
              <Arcade className="text-xl text-amber-300 sm:text-2xl">WORLD CLEAR!</Arcade>
              <p className="mt-2 font-display text-3xl">{clear.world.quest.emoji} {clear.world.quest.name}</p>
              <p className="mt-1 text-sm text-zinc-200">{clear.world.quest.bossName} is defeated. {clear.world.quest.name} is yours!</p>
              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                <Chip tone="violet">+200 XP</Chip><Chip tone="mango">+50 🪙</Chip><Chip tone="billabong">🏅 {clear.world.quest.name} badge</Chip>
              </div>
              {clear.opened.length > 0 && <p className="mt-3 font-ui text-sm font-bold text-croc-300">The warp gate opens to {clear.opened.map((w) => `${w.quest.emoji} ${w.quest.name}`).join(' & ')}</p>}
              <PixelButton className="mt-4" tone="mango" icon="map" onClick={() => onward.current()}>{clear.opened.length ? 'Warp onward!' : 'Nice!'}</PixelButton>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
