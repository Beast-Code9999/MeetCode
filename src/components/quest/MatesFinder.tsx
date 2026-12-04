import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { usePresence } from '../../hooks/useCtx'
import type { CrocLook } from '../../lib/cosmetics'
import { frame, PANEL_DARK } from '../../lib/frame'
import { CritterAvatar } from '../pixel/Croc'

export interface MateSpot {
  id: string
  username: string
  look: CrocLook
  me?: boolean
  worldIndex: number
  worldEmoji: string
  worldName: string
  /** 1-based level within the world */
  level: number
  levels: number
  boss: boolean
}

interface Props {
  mates: MateSpot[]
  /** mates are drawn on the map */
  shown: boolean
  onToggle: () => void
  onFind: (m: MateSpot) => void
}

const GOLD = { edge: '#6b4507', fill: '#ffc53d', light: '#ffe08a', dark: '#f5a623' }

/** SPEC §30 "Where's everyone?": a floating button on the quest map listing every critter and where they stand. */
export function MatesFinder({ mates, shown, onToggle, onFind }: Props) {
  const [open, setOpen] = useState(false)
  const { online } = usePresence()
  const live = new Set(online.map((o) => o.user_id))
  const others = mates.filter((m) => !m.me).length
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [open])
  if (!others) return null

  return (
    <>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Where are my mates?"
        className="px-press fixed right-4 bottom-[8.75rem] z-40 flex items-center gap-1 px-3 py-2 font-ui text-sm font-extrabold md:bottom-[4.25rem]"
        style={frame(GOLD, 2, '#3a2604')}>
        <span aria-hidden>👥</span><span className="text-[#2a1a02]">Mates</span>
        <span className="ml-0.5 rounded-full bg-[#2a1a02] px-1.5 text-[11px] leading-4 text-amber-200">{others}</span>
      </button>
      <AnimatePresence>
        {open && (
          <>
            <button type="button" aria-label="Close" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
            <motion.div role="dialog" aria-label="Where's everyone?" initial={{ opacity: 0, y: 12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.96 }}
              className="fixed right-4 bottom-[12rem] z-50 flex max-h-[min(28rem,60vh)] w-[min(20rem,calc(100vw-2rem))] flex-col md:bottom-[7.5rem]"
              style={frame(PANEL_DARK, 3, '#050b07')}>
              <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
                <p className="font-ui text-sm font-extrabold text-amber-200">🗺️ Where's everyone?</p>
                <button type="button" onClick={onToggle} aria-pressed={shown} className="font-ui text-[11px] font-bold text-amber-300 hover:underline">
                  {shown ? 'Hide on map' : 'Show on map'}
                </button>
              </div>
              <ul className="min-h-0 flex-1 overflow-y-auto p-1.5" aria-label="Critters on the map">
                {mates.map((m) => (
                  <li key={m.id}>
                    <button type="button" data-mate={m.username} onClick={() => { onFind(m); setOpen(false) }}
                      className={`flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-white/5 ${m.me ? 'bg-amber-300/10' : ''}`}>
                      <span className="relative shrink-0">
                        <CritterAvatar species={m.look.species} skin={m.look.skin} hat={m.look.hat} size={34} pose="idle" />
                        {live.has(m.id) && !m.me && <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 bg-croc-400 ring-2 ring-zinc-900" title="Online now" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-ui text-sm font-bold">{m.me ? 'You' : m.username}</span>
                        <span className="block truncate text-[11px] text-zinc-400">
                          {m.worldEmoji} W{m.worldIndex + 1} {m.worldName} · {m.boss ? '👑 Boss' : `Lvl ${m.level}/${m.levels}`}
                        </span>
                      </span>
                      <span className="shrink-0 font-ui text-[11px] font-bold text-amber-300">📍</span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="border-t border-white/10 px-3 py-1.5 text-[11px] text-zinc-400">
                Tap someone to fly there. Want a closer look? <Link to="/leaderboard?view=stats" className="text-amber-300 hover:underline" onClick={() => setOpen(false)}>Race chart →</Link>
              </p>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
