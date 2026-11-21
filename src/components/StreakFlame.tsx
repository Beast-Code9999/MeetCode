import { motion, useReducedMotion } from 'framer-motion'

/** SPEC §5: flame size/colour scale with the streak — orange <7, red 7–29, blue 30+. "🔥 12 · 🧊 1" */
export function StreakFlame({ streak, freezes = 0, size = 'md' }: { streak: number; freezes?: number; size?: 'sm' | 'md' | 'lg' }) {
  const reduce = useReducedMotion()
  const color = streak >= 30 ? 'text-sky-400' : streak >= 7 ? 'text-red-500' : 'text-orange-400'
  const hue = streak >= 30 ? 'hue-rotate(180deg) saturate(1.5)' : streak >= 7 ? 'saturate(1.6) hue-rotate(-15deg)' : 'none'
  const scale = streak === 0 ? 0.85 : Math.min(1.5, 1 + streak / 60)
  const text = { sm: 'text-sm', md: 'text-base', lg: 'text-2xl' }[size]
  return (
    <span className={`inline-flex items-center gap-1 font-bold tabular-nums ${text}`} title={`${streak}-day streak · ${freezes} freeze${freezes === 1 ? '' : 's'}`}>
      <motion.span
        style={{ filter: streak === 0 ? 'grayscale(1)' : hue, display: 'inline-block' }}
        animate={reduce || streak === 0 ? undefined : { scale: [scale, scale * 1.12, scale], rotate: [0, -4, 4, 0] }}
        transition={{ duration: 1.6, repeat: Infinity }}
      >
        🔥
      </motion.span>
      <span className={streak ? color : 'text-zinc-500'}>{streak}</span>
      {freezes > 0 && <span className="ml-1 text-sky-300">· 🧊 {freezes}</span>}
    </span>
  )
}
