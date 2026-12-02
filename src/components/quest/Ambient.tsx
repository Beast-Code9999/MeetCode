import { memo, useMemo, type CSSProperties } from 'react'
import { rng } from '../../lib/pixel'
import type { Ambient as Kind } from '../../lib/worldThemes'

const CLASS: Record<Kind, string> = {
  fireflies: 'amb-blink', bubbles: 'amb-rise', embers: 'amb-rise', leaves: 'amb-fall', stars: 'amb-blink', dust: 'amb-drift',
  clouds: 'amb-drift', binary: 'amb-fall', coins: 'amb-fall', sparkles: 'amb-blink', waves: 'amb-wave',
}

/** One world's ambient life: a few dozen tiny CSS-animated particles (cheap; paused offscreen by content-visibility). */
export const Ambient = memo(function Ambient({ kind, color, W, H, seed }: { kind: Kind; color: string; W: number; H: number; seed: number }) {
  const parts = useMemo(() => {
    const r = rng(seed)
    const n = Math.min(60, Math.round((W * H) / (kind === 'stars' ? 9000 : 16000)))
    return Array.from({ length: n }, () => ({ x: r() * W, y: r() * H, d: 3 + r() * 6, delay: -r() * 8, s: r(), bit: r() < 0.5 ? '0' : '1' }))
  }, [kind, W, H, seed])
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {parts.map((p, i) => {
        const style = { left: p.x, top: p.y, '--d': `${p.d}s`, '--delay': `${p.delay}s` } as CSSProperties
        const cls = `absolute ${CLASS[kind]}`
        switch (kind) {
          case 'binary':
            return <span key={i} className={`${cls} font-mono text-[11px] font-bold`} style={{ ...style, color, opacity: 0.7 }}>{p.bit}</span>
          case 'clouds':
            return <span key={i} className={cls} style={{ ...style, width: 40 + p.s * 50, height: 10 + p.s * 6, background: color, opacity: 0.55, borderRadius: 4, boxShadow: `12px -6px 0 -2px ${color}` }} />
          case 'leaves':
            return <span key={i} className={cls} style={{ ...style, width: 6, height: 4, background: p.s < 0.5 ? color : '#c9a24a' }} />
          case 'waves':
            return <span key={i} className={cls} style={{ ...style, width: 18 + p.s * 26, height: 3, background: color, opacity: 0.35 }} />
          case 'coins':
            return <span key={i} className={cls} style={{ ...style, width: 7, height: 7, borderRadius: 999, background: color, boxShadow: 'inset -2px -2px 0 #b8860b' }} />
          case 'sparkles':
            return <span key={i} className={cls} style={{ ...style, width: 3, height: 3, background: color, boxShadow: `0 -4px 0 ${color}, 0 4px 0 ${color}, -4px 0 0 ${color}, 4px 0 0 ${color}` }} />
          case 'dust':
            return <span key={i} className={cls} style={{ ...style, width: 3, height: 3, background: color, opacity: 0.6 }} />
          case 'bubbles':
            return <span key={i} className={cls} style={{ ...style, width: 6 + p.s * 6, height: 6 + p.s * 6, border: `2px solid ${color}`, borderRadius: 999, opacity: 0.7 }} />
          case 'embers':
            return <span key={i} className={cls} style={{ ...style, width: 3 + p.s * 2, height: 3 + p.s * 2, background: color, boxShadow: `0 0 6px ${color}` }} />
          default: // fireflies, stars
            return <span key={i} className={cls} style={{ ...style, width: kind === 'stars' && p.s > 0.8 ? 3 : 2, height: kind === 'stars' && p.s > 0.8 ? 3 : 2, background: color, boxShadow: kind === 'fireflies' ? `0 0 6px ${color}` : undefined }} />
        }
      })}
    </div>
  )
})
