import type { CSSProperties } from 'react'

// a few motes per glow, spread across the ring (deterministic so they don't jump on re-render)
const MOTES = [
  { x: 22, dx: -3, d: 2.6, delay: 0 },
  { x: 70, dx: 4, d: 3.1, delay: 0.9 },
  { x: 46, dx: 1, d: 2.2, delay: 1.6 },
  { x: 34, dx: -5, d: 3.4, delay: 2.2 },
  { x: 60, dx: 3, d: 2.8, delay: 0.4 },
]

interface Props {
  /** ring width in px (about the critter's width) */
  w: number
  /** fewer motes for small critters */
  motes?: number
  /** stagger so a crowd doesn't pulse in sync */
  phase?: number
  className?: string
}

/**
 * A golden glow at a critter's feet: a ring of light on the ground, a soft beam rising out of it and motes
 * drifting up, like a resting place in a fantasy game. Purely decorative; sits behind the critter.
 */
export function GraceGlow({ w, motes = 5, phase = 0, className = '' }: Props) {
  const style = { '--w': `${w}px`, '--phase': `${-phase}s` } as CSSProperties
  return (
    <span className={`grace ${className}`} style={style} aria-hidden data-grace>
      <span className="grace-beam" />
      <span className="grace-ring grace-ripple" />
      <span className="grace-ring" />
      {MOTES.slice(0, motes).map((m, i) => (
        <span key={i} className="grace-mote" style={{ left: `${m.x}%`, '--dx': `${m.dx}px`, '--d': `${m.d}s`, '--delay': `${m.delay - phase}s` } as CSSProperties} />
      ))}
    </span>
  )
}
