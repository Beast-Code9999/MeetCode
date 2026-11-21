import { useEffect, useMemo, useState } from 'react'
import { skinPalette } from '../lib/skinPalette'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import confetti from 'canvas-confetti'
import { tierByName, TIERS } from '../lib/ranking'
import { play, type Sound } from '../lib/sfx'
import { speciesById } from '../lib/critters'
import { critterAvatar, TIER_HATS } from '../lib/sprites'
import type { Palette } from '../lib/pixel'
import { Arcade, PixelButton, SpeechBubble } from './pixel/kit'
import { Sprite } from './pixel/Sprite'

interface Props {
  tierName: string | null
  species?: string
  skin?: string
  onClose: () => void
  confettiEmoji?: string[]
  sound?: string
}

// Flicker schedule (ms) — speeds up like a classic evolution.
const STEPS = [420, 360, 300, 260, 220, 180, 150, 120, 100, 85, 70, 60, 55, 50, 50, 50]

/** Rank-up = your critter EVOLVES (SPEC §4 rank-up overlay). */
export function EvolutionOverlay({ tierName, species = 'croc', skin = 'classic', onClose, confettiEmoji, sound }: Props) {
  const reduce = useReducedMotion()
  const tier = tierName ? tierByName(tierName) : undefined
  const idx = tier ? TIERS.indexOf(tier) : 0
  const [step, setStep] = useState(0)
  const done = !!tier && (reduce || step >= STEPS.length)

  // cheap to draw (two small grids), so no manual memo: the React Compiler handles it
  const oldGrid = critterAvatar(species, { eye: 'wide', mouth: 'o' }, TIER_HATS[Math.max(0, idx - 1)])
  const newGrid = critterAvatar(species, { eye: 'happy', mouth: 'chomp' }, TIER_HATS[idx])
  const pal = skinPalette(skin, species)
  const kind = speciesById(species).name.toLowerCase()
  const white = useMemo<Palette>(() => Object.fromEntries(Object.keys(pal).map((k) => [k, '#ffffff'])), [pal])

  useEffect(() => {
    if (!tier || reduce) return
    if (step >= STEPS.length) return
    const t = setTimeout(() => setStep((s) => s + 1), STEPS[step])
    return () => clearTimeout(t)
  }, [tier, step, reduce])

  useEffect(() => {
    if (!done) return
    play(((sound as Sound) || 'evolve') as Sound, 0.6)
    if (reduce) return
    const shapes = confettiEmoji?.length ? confettiEmoji.map((text) => confetti.shapeFromText({ text, scalar: 2 })) : undefined
    const burst = (x: number) => confetti({ particleCount: shapes ? 50 : 110, spread: 90, startVelocity: 55, origin: { x, y: 0.65 }, zIndex: 10001, shapes, scalar: shapes ? 2 : 1, colors: ['#5cc531', '#86dc4c', '#ffc53d', '#ff6fa8', '#3fd9c8'] })
    burst(0.25)
    burst(0.75)
  }, [done, reduce, confettiEmoji, sound])

  useEffect(() => {
    if (!tier) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tier, onClose])

  const showNew = step % 2 === 1
  const silhouette = step % 3 === 2

  return (
    <AnimatePresence>
      {tier && (
        <motion.div
          className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#050b07]/95 p-6 text-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-label={`Evolution: ${tier.name}`}
        >
          {!done ? (
            <>
              <p className="mb-6 font-ui text-xl font-extrabold text-zinc-100">What?! Your {kind} is evolving!</p>
              <Sprite grid={showNew ? newGrid : oldGrid} palette={silhouette ? white : pal} scale={9} />
            </>
          ) : (
            <>
              {!reduce && <motion.div className="pointer-events-none fixed inset-0 bg-white" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.5 }} />}
              <motion.div initial={reduce ? { opacity: 0 } : { scale: 0.3, y: 40 }} animate={reduce ? { opacity: 1 } : { scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
                <motion.div animate={reduce ? undefined : { y: [0, -10, 0] }} transition={{ duration: 0.8, repeat: Infinity, repeatDelay: 0.6 }}>
                  <Sprite grid={newGrid} palette={pal} scale={9} />
                </motion.div>
              </motion.div>
              <p className="mt-4 font-ui text-sm tracking-[0.3em] text-croc-300 uppercase">Evolution complete</p>
              <Arcade className={`mt-3 block text-2xl sm:text-3xl ${tier.color}`}>{tier.name}</Arcade>
              <SpeechBubble tail="bottom" className="mt-6 max-w-sm">
                Crikey! Your {kind} evolved into {/^[aeiou]/i.test(tier.name) ? 'an ' : 'a '}<b>{tier.name}</b> {tier.emoji}. The whole billabong heard about it.
              </SpeechBubble>
              <PixelButton className="mt-8" size="lg" onClick={onClose}>
                Let's go
              </PixelButton>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
