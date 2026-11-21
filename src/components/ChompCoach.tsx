import { useMemo } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { quip } from '../lib/quips'
import type { RunResult } from '../runners/runner'
import { useCrocLook } from '../hooks/useEquipped'
import { useAuth } from '../hooks/useAuth'
import { CritterAvatar, type Pose } from './pixel/Croc'
import { SpeechBubble } from './pixel/kit'

/** Your critter watches you code: thinks while tests run, chomps on AC, cries on WA, naps on timeouts. */
export function ChompCoach({ busy, run, accepted, nonce }: { busy: boolean; run: RunResult | null; accepted: boolean; nonce: number }) {
  const { profile } = useAuth()
  const look = useCrocLook(profile)
  const { pose, line } = useMemo((): { pose: Pose; line: string } => {
    const seed = (nonce * 9301 + 49297) % 233280 / 233280
    if (busy) return { pose: 'think', line: quip('running', seed) }
    if (!run) return { pose: 'idle', line: quip('idle', seed) }
    if (run.status === 'timeout') return { pose: 'sleep', line: quip('timeout', seed) }
    if (run.passed && accepted) return { pose: 'chomp', line: quip('pass', seed) }
    if (run.passed) return { pose: 'happy', line: 'All green! Now hit Submit. 🟢' }
    return { pose: 'sad', line: quip('fail', seed) }
  }, [busy, run, accepted, nonce])
  return (
    <div className="flex items-center gap-2">
      <motion.div key={pose} initial={{ y: 6, scale: 0.9 }} animate={pose === 'chomp' ? { y: [0, -8, 0, -6, 0], scale: 1 } : { y: 0, scale: 1 }} transition={{ duration: 0.6 }}>
        <CritterAvatar species={look.species} skin={look.skin} hat={look.hat} pose={pose} size={52} alive={pose === 'idle'} bg="transparent" ring="transparent" />
      </motion.div>
      <AnimatePresence mode="wait">
        <motion.div key={line} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
          <SpeechBubble className="max-w-[14rem] text-xs">{line}</SpeechBubble>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
