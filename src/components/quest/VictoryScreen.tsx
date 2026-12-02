import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import confetti from 'canvas-confetti'
import type { BiomeId } from '../../lib/biomes'
import { bugName, bugPalette } from '../../lib/bugs'
import type { CrocLook } from '../../lib/cosmetics'
import { rng } from '../../lib/pixel'
import { getProblem, QUESTS } from '../../lib/problems'
import { worldOf } from '../../lib/questMap'
import { play } from '../../lib/sfx'
import type { SubmitResponse } from '../../lib/types'
import { Critter } from '../pixel/Croc'
import { Arcade, Chip, PixelButton } from '../pixel/kit'
import { SwampScene } from '../pixel/SwampScene'
import { BugSprite } from './BugSprite'

type Phase = 'face-off' | 'strike' | 'boom' | 'victory'

/** SPEC §28.3 After a quest level is cleared: the fight replays on a full-screen stage, then VICTORY → march on. */
export function VictoryScreen({ problemId, response, look, onContinue, onStay }: {
  problemId: string
  response: SubmitResponse
  look: CrocLook
  onContinue: () => void
  onStay: () => void
}) {
  const reduce = useReducedMotion()
  const quest = worldOf(problemId)!
  const boss = quest.bossId === problemId
  const idx = [...quest.problemIds, quest.bossId].indexOf(problemId)
  const next = boss ? null : getProblem([...quest.problemIds, quest.bossId][idx + 1] ?? '')
  const [phase, setPhase] = useState<Phase>(reduce ? 'victory' : 'face-off')
  const colors = useMemo(() => Object.values(bugPalette(quest.id, boss)).slice(0, 4), [quest.id, boss])

  useEffect(() => {
    if (reduce) return
    const steps: [Phase, number][] = [['strike', 700], ['boom', boss ? 1500 : 1100], ['victory', boss ? 2400 : 1800]]
    const timers = steps.map(([p, t]) => setTimeout(() => {
      setPhase(p)
      if (p === 'strike') play('chomp', 0.5)
      if (p === 'boom') play(boss ? 'ko' : 'coin', 0.5)
      if (p === 'victory') {
        play(boss ? 'evolve' : 'badge', 0.5)
        confetti({ particleCount: boss ? 200 : 90, spread: boss ? 120 : 80, origin: { y: 0.55 }, zIndex: 9998, colors })
      }
    }, t))
    return () => timers.forEach(clearTimeout)
  }, [reduce, boss]) // eslint-disable-line react-hooks/exhaustive-deps

  const shards = useMemo(() => {
    const r = rng(problemId.length * 97)
    return Array.from({ length: boss ? 44 : 26 }, (_, i) => {
      const a = (i / (boss ? 44 : 26)) * Math.PI * 2 + r() * 0.4
      const d = 120 + r() * (boss ? 240 : 140)
      return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, s: 6 + r() * (boss ? 12 : 8), c: colors[i % colors.length] }
    })
  }, [problemId, boss, colors])

  const won = phase === 'victory'
  return (
    <motion.div className="fixed inset-0 z-[70] overflow-hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-label="Victory">
      <div className="absolute inset-0 bg-zinc-950">
        <SwampScene className="h-full w-full" w={200} h={110} biome={quest.biome as BiomeId} croc={false} seed={7} />
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-zinc-950/40 via-zinc-950/20 to-zinc-950/85" />

      <div className="relative flex h-full flex-col items-center justify-center gap-6 p-4">
        <Arcade className="text-xs text-amber-200 text-outline sm:text-sm">{quest.emoji} WORLD {QUESTS.indexOf(quest) + 1} · {quest.name.toUpperCase()} · {boss ? 'BOSS BATTLE' : `LEVEL ${QUESTS.indexOf(quest) + 1}-${idx + 1}`}</Arcade>

        {/* the stage */}
        <div className="relative flex h-56 w-full max-w-3xl items-end justify-center gap-10 sm:gap-24">
          <motion.div animate={phase === 'strike' ? { x: [0, 90, 0] } : won ? { y: [0, -18, 0] } : { x: 0 }} transition={phase === 'strike' ? { duration: 0.45 } : won ? { duration: 0.6, repeat: Infinity, repeatDelay: 0.4 } : {}}>
            <Critter species={look.species} skin={look.skin} hat={look.hat} pose={won ? 'happy' : 'angry'} scale={4} chomping={phase === 'strike'} walk={phase === 'face-off'} />
          </motion.div>
          <div className="relative">
            <AnimatePresence>
              {(phase === 'face-off' || phase === 'strike') && (
                <motion.div key="bug" exit={{ scale: 1.4, opacity: 0, transition: { duration: 0.25 } }}
                  animate={phase === 'strike' ? { x: [0, 12, -10, 8, 0] } : { y: [0, -6, 0] }}
                  transition={phase === 'face-off' ? { duration: 0.8, repeat: Infinity } : { duration: 0.4 }}>
                  <BugSprite id={problemId} world={quest.id} boss={boss} scale={boss ? 7 : 7} hit={phase === 'strike'} />
                </motion.div>
              )}
            </AnimatePresence>
            {(phase === 'boom' || won) && (
              <div className="pointer-events-none absolute bottom-16 left-1/2" aria-hidden>
                {shards.map((s, i) => (
                  <motion.span key={i} className="absolute block" style={{ width: s.s, height: s.s, background: s.c }}
                    initial={{ x: 0, y: 0, opacity: 1 }} animate={{ x: s.dx, y: s.dy, opacity: 0 }} transition={{ duration: 1.2, ease: 'easeOut' }} />
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="min-h-[13rem] text-center">
          <AnimatePresence mode="wait">
            {!won ? (
              <motion.p key="vs" className="font-ui text-lg font-bold text-white text-outline" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                {boss ? `👑 ${quest.bossName}` : `🐛 ${bugName(problemId)}`} vs {look.critterName}…
              </motion.p>
            ) : (
              <motion.div key="win" initial={{ y: -40, opacity: 0, scale: 0.7 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="flex flex-col items-center">
                <Arcade className="text-4xl text-amber-300 text-outline sm:text-6xl">{boss ? 'BOSS DEFEATED!' : 'VICTORY!'}</Arcade>
                <p className="mt-2 font-ui text-base font-bold text-white text-outline">{boss ? `${quest.bossName} falls. ${quest.name} is conquered!` : `${bugName(problemId)} squashed. ${getProblem(problemId)?.title} cleared!`}</p>
                <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                  {response.mp_delta > 0 && <Chip tone="mango">+{response.mp_delta} MP</Chip>}
                  {response.coins_delta > 0 && <Chip tone="sunset">+{response.coins_delta} 🪙</Chip>}
                  {response.xp_delta > 0 && <Chip tone="violet">+{response.xp_delta} XP</Chip>}
                  {response.streak > 0 && <Chip tone="hibiscus">🔥 {response.streak}-day streak</Chip>}
                  {boss && <Chip tone="billabong">🏅 {quest.name} badge</Chip>}
                </div>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <PixelButton tone="mango" size="lg" icon="map" onClick={onContinue}>{boss ? 'Through the warp gate →' : next ? `March on to ${next.title} →` : 'Continue the journey →'}</PixelButton>
                  <PixelButton tone="stone" onClick={onStay}>Stay here</PixelButton>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      {!won && <button onClick={() => setPhase('victory')} className="absolute right-4 bottom-4 font-ui text-xs text-zinc-300 hover:text-white">Skip ›</button>}
    </motion.div>
  )
}
