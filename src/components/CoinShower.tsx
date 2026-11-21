import { useMemo } from 'react'
import { useReducedMotion } from 'framer-motion'
import { rng } from '../lib/pixel'
import { ICON_PALETTE, ICONS } from '../lib/sprites'
import { Sprite } from './pixel/Sprite'

/** Pixel coins raining down (AC celebration). Re-mount with a new key to replay. */
export function CoinShower({ count = 24, seed = 1 }: { count?: number; seed?: number }) {
  const reduce = useReducedMotion()
  const coins = useMemo(() => {
    const r = rng(seed * 7919)
    return Array.from({ length: count }, (_, i) => ({ x: r() * 100, d: r() * 0.9, dur: 1.4 + r() * 1.2, s: 2 + (i % 3) }))
  }, [count, seed])
  if (reduce) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-[9000] overflow-hidden" aria-hidden>
      {coins.map((c, i) => (
        <div key={i} className="absolute top-0" style={{ left: `${c.x}%`, animation: `coin-fall ${c.dur}s steps(14) ${c.d}s forwards`, transform: 'translateY(-40px)' }}>
          <Sprite grid={ICONS.coin} palette={ICON_PALETTE} scale={c.s} />
        </div>
      ))}
    </div>
  )
}
