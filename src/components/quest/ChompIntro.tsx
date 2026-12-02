import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Chomp } from '../pixel/Croc'
import { PixelButton } from '../pixel/kit'
import { BugSprite } from './BugSprite'
import { frame } from '../../lib/frame'

const PAGES = (name: string) => [
  { pose: 'happy' as const, text: `G'day ${name}! I'm Chomp. Welcome to the Quest Trail: the fastest road from "what's a hash map?" to acing a big-tech coding interview.` },
  { pose: 'wow' as const, bug: true, text: `Trouble is, the Top End is crawling with Bugs. Off-by-One Imps. Null Pointer Wisps. Heisenbugs. Every level is a real interview problem, and solving it squashes its Bug.` },
  { pose: 'idle' as const, text: `There are 18 worlds, and each one teaches a skill in the order the pros learn them: Hash Harbour first, all the way to Bitwise Bay. That's the NeetCode 150, the classic interview set.` },
  { pose: 'cool' as const, boss: true, text: `At the end of every world waits a Boss: the hardest problem there. Beat it to conquer the world, grab 200 XP, 50 coins and a badge, and open the next worlds on the map.` },
  { pose: 'wink' as const, text: `Stuck? Every problem has a 💡 hint power-up, and the ? blocks are bonus warm-ups. Squash a Bug, come back here, and watch your critter march on. Ready? Let's go!` },
]

/** Typewriter text that respects reduced motion. */
function useTypewriter(text: string, speed = 18) {
  const reduce = useReducedMotion()
  const [n, setN] = useState(reduce ? text.length : 0)
  const [prev, setPrev] = useState(text)
  if (prev !== text) {
    setPrev(text)
    setN(reduce ? text.length : 0)
  }
  useEffect(() => {
    if (n >= text.length) return
    const t = setTimeout(() => setN((x) => Math.min(text.length, x + 2)), speed)
    return () => clearTimeout(t)
  }, [n, text, speed])
  return { shown: text.slice(0, n), done: n >= text.length, finish: () => setN(text.length) }
}

/** SPEC §28: Chomp explains quests the first time you arrive (and any time you ask). */
export function ChompIntro({ name, onDone }: { name: string; onDone: () => void }) {
  const pages = PAGES(name)
  const [i, setI] = useState(0)
  const page = pages[i]
  const tw = useTypewriter(page.text)
  const next = () => (tw.done ? (i + 1 < pages.length ? setI(i + 1) : onDone()) : tw.finish())
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
      className="relative overflow-hidden p-4 sm:p-6" style={frame({ edge: '#0b1a0f', fill: 'var(--color-zinc-900)', light: 'var(--color-zinc-800)' }, 3, '#050b07')}
      onClick={next} role="dialog" aria-label="Chomp explains quests">
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-end">
        <div className="relative shrink-0">
          <Chomp pose={page.pose} scale={3} chomping={!tw.done} />
          <AnimatePresence>
            {(page.bug || page.boss) && (
              <motion.span key={i} className="absolute -right-16 bottom-0" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0 }}>
                <BugSprite id={page.boss ? 'n-queens' : 'two-sum'} world={page.boss ? 'backtrack-bush' : 'hash-harbour'} boss={!!page.boss} scale={page.boss ? 3 : 3.5} />
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative rounded-2xl bg-[#f4f9ef] p-4 font-ui text-base leading-relaxed font-bold text-zinc-950 sm:text-lg" aria-live="polite">
            <span className="absolute top-1/2 -left-[7px] hidden h-3 w-3 -translate-y-1/2 rotate-45 bg-[#f4f9ef] sm:block" />
            {tw.shown}
            {!tw.done && <span className="ml-0.5 inline-block w-2 animate-pulse bg-zinc-950">&nbsp;</span>}
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex gap-1" aria-hidden>{pages.map((_, k) => <span key={k} className={`h-2 w-2 rounded-full ${k <= i ? 'bg-amber-300' : 'bg-zinc-700'}`} />)}</div>
            <div className="flex gap-2">
              <button onClick={(e) => (e.stopPropagation(), onDone())} className="font-ui text-xs text-zinc-400 hover:text-white">Skip</button>
              <PixelButton size="sm" tone={i + 1 === pages.length ? 'mango' : 'croc'} onClick={(e) => (e.stopPropagation(), next())}>
                {i + 1 === pages.length && tw.done ? "Let's go!" : 'Next'}
              </PixelButton>
            </div>
          </div>
        </div>
      </div>
    </motion.section>
  )
}
