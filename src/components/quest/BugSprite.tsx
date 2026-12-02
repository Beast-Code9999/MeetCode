import { memo, useMemo } from 'react'
import { bugGrids, bugPalette } from '../../lib/bugs'
import { height, toPaths, width } from '../../lib/pixel'

/** A level's Bug: two frames swapped by CSS (no React re-renders), with an occasional glitch flicker. */
export const BugSprite = memo(function BugSprite({ id, world, boss = false, scale = 4, dim = false, hit = false, className = '' }: {
  id: string
  world: string
  boss?: boolean
  scale?: number
  /** locked levels show a shadowy silhouette */
  dim?: boolean
  /** flash white (being chomped) */
  hit?: boolean
  className?: string
}) {
  const [a, b] = bugGrids(id, boss)
  const palette = useMemo(() => (dim ? Object.fromEntries(Object.keys(bugPalette(world, boss)).map((k) => [k, k === 'o' ? '#0b0f12' : '#2a3540'])) : bugPalette(world, boss)), [world, boss, dim])
  const pa = useMemo(() => toPaths(a, palette), [a, palette])
  const pb = useMemo(() => toPaths(b, palette), [b, palette])
  const w = width(a), h = height(a)
  return (
    <span className={`relative inline-block ${dim ? '' : 'bug-glitch'} ${className}`} style={{ width: w * scale, height: h * scale, filter: hit ? 'brightness(3) saturate(0)' : undefined }} aria-hidden>
      <svg viewBox={`0 0 ${w} ${h}`} width={w * scale} height={h * scale} shapeRendering="crispEdges" className="absolute inset-0 bug-frame-a">
        {pa.map((p) => <path key={p.color} d={p.d} fill={p.color} />)}
      </svg>
      <svg viewBox={`0 0 ${w} ${h}`} width={w * scale} height={h * scale} shapeRendering="crispEdges" className="absolute inset-0 bug-frame-b">
        {pb.map((p) => <path key={p.color} d={p.d} fill={p.color} />)}
      </svg>
    </span>
  )
})
