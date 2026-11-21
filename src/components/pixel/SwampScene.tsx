import { memo, useMemo, useState, type ReactNode } from 'react'
import { skinPalette } from '../../lib/skinPalette'
import { rng, toPaths } from '../../lib/pixel'
import { critterPeek } from '../../lib/sprites'
import { darwinTimeOfDay, type TimeOfDay } from '../../lib/time'

const SKY: Record<TimeOfDay, { bands: string[]; shore: string; shore2: string; water: [string, string]; glint: string; sun: string | null; moon: boolean }> = {
  dawn: { bands: ['#283766', '#4b4f86', '#8a5f97', '#c97b95', '#f2a07a', '#ffc58a'], shore: '#2c2f45', shore2: '#3b3d58', water: ['#4b5a86', '#3a4770'], glint: '#ffd3a6', sun: '#ffd27a', moon: false },
  day: { bands: ['#2f8fe8', '#45a3f2', '#62b6f7', '#86c9fb', '#a8dcfc', '#c9ecfd'], shore: '#2f6a3a', shore2: '#3f8048', water: ['#2a9d8f', '#1f7f73'], glint: '#c9fff5', sun: '#fff3a8', moon: false },
  dusk: { bands: ['#2a1f5c', '#53307a', '#93407f', '#d9566b', '#ff7f4f', '#ffb257'], shore: '#2a1830', shore2: '#3c2238', water: ['#6b3d63', '#4d2c50'], glint: '#ffb257', sun: '#ffd24f', moon: false },
  night: { bands: ['#070b1f', '#0b1230', '#111a40', '#17224d', '#1d2b58', '#233461'], shore: '#060d0a', shore2: '#0b1711', water: ['#0f1c38', '#0a142b'], glint: '#9fb8ff', sun: null, moon: true },
}

interface Props {
  tod?: TimeOfDay
  /** art pixels (scene is W×H units, scaled to fill) */
  w?: number
  h?: number
  seed?: number
  skin?: string
  /** whose critter peeks out of the water (default Chomp) */
  species?: string
  className?: string
  children?: ReactNode
  croc?: boolean
}

/** Procedural pixel billabong. Rendered as one crisp SVG; animations are CSS (respect reduced motion). */
export const SwampScene = memo(function SwampScene({ tod: todProp, w = 200, h = 64, seed = 7, skin = 'classic', species = 'croc', className = '', children, croc = true }: Props) {
  const [tod] = useState<TimeOfDay>(() => todProp ?? darwinTimeOfDay())
  const sky = SKY[todProp ?? tod]
  const horizon = Math.round(h * 0.62)
  const scene = useMemo(() => {
    const r = rng(seed)
    // sky bands with 1-row checker dither between them
    const bandH = horizon / sky.bands.length
    const bands = sky.bands.map((c, i) => ({ y: Math.round(i * bandH), h: Math.ceil(bandH) + 1, c }))
    const dither: { x: number; y: number; c: string }[] = []
    sky.bands.forEach((c, i) => {
      if (i === 0) return
      const y = Math.round(i * bandH)
      for (let x = 0; x < w; x += 2) dither.push({ x: x + (y % 2), y: y - 1, c })
    })
    const stars = tod === 'night' || tod === 'dawn' ? Array.from({ length: tod === 'night' ? 45 : 10 }, () => ({ x: Math.floor(r() * w), y: Math.floor(r() * horizon * 0.8), big: r() < 0.15, d: r() * 4 })) : []
    const clouds = tod !== 'night' ? Array.from({ length: 4 }, (_, i) => ({ y: 4 + Math.floor(r() * horizon * 0.45), w: 10 + Math.floor(r() * 14), dur: 70 + r() * 80, delay: -r() * 120 - i * 10 })) : []
    // mangrove shoreline: two layers of blocky canopy
    const shore: { x: number; top: number }[] = []
    const shore2: { x: number; top: number }[] = []
    let t1 = 4, t2 = 2
    for (let x = 0; x < w; x++) {
      t1 = Math.max(1, Math.min(9, t1 + (r() < 0.5 ? -1 : 1) * (r() < 0.6 ? 1 : 0)))
      t2 = Math.max(0, Math.min(5, t2 + (r() < 0.5 ? -1 : 1) * (r() < 0.5 ? 1 : 0)))
      shore.push({ x, top: horizon - t1 })
      shore2.push({ x, top: horizon - t2 })
    }
    // trunks poking above the canopy
    const trees = Array.from({ length: Math.round(w / 22) }, () => ({ x: Math.floor(r() * w), hgt: 6 + Math.floor(r() * 8), cw: 5 + Math.floor(r() * 5) }))
    const glints = Array.from({ length: 34 }, () => ({ x: Math.floor(r() * w), y: horizon + 2 + Math.floor(r() * (h - horizon - 3)), len: 2 + Math.floor(r() * 5), d: r() * 3 }))
    const pads = Array.from({ length: Math.round(w / 34) }, () => ({ x: Math.floor(r() * (w - 8)), y: horizon + 5 + Math.floor(r() * (h - horizon - 9)), flower: r() < 0.5 }))
    const reeds = [...Array.from({ length: 9 }, (_, i) => ({ x: i * 2 + Math.floor(r() * 2), hgt: 8 + Math.floor(r() * 12) })), ...Array.from({ length: 9 }, (_, i) => ({ x: w - 20 + i * 2 + Math.floor(r() * 2), hgt: 8 + Math.floor(r() * 12) }))]
    const flies = tod === 'night' || tod === 'dusk' ? Array.from({ length: 14 }, () => ({ x: Math.floor(r() * w), y: horizon - 12 + Math.floor(r() * 22), d: r() * 4 })) : []
    return { bands, dither, stars, clouds, shore, shore2, trees, glints, pads, reeds, flies }
  }, [seed, w, h, horizon, sky, tod])

  const peek = useMemo(() => toPaths(critterPeek(species, 'open'), skinPalette(skin, species)), [skin, species])
  const sunX = tod === 'dusk' ? Math.round(w * 0.62) : Math.round(w * 0.78)
  const sunY = tod === 'dusk' ? horizon - 3 : tod === 'dawn' ? horizon - 6 : Math.round(horizon * 0.3)

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" className="absolute inset-0 h-full w-full" aria-hidden>
        {scene.bands.map((b) => <rect key={b.y} x={0} y={b.y} width={w} height={b.h} fill={b.c} />)}
        {scene.dither.map((d, i) => <rect key={i} x={d.x} y={d.y} width={1} height={1} fill={d.c} />)}
        {scene.stars.map((s, i) => (
          <rect key={i} x={s.x} y={s.y} width={s.big ? 2 : 1} height={s.big ? 2 : 1} fill="#fffbe0" style={{ animation: `firefly ${3 + s.d}s steps(2) ${s.d}s infinite` }} />
        ))}
        {sky.sun && (
          <g>
            <rect x={sunX - 5} y={sunY - 7} width={10} height={14} fill={sky.sun} />
            <rect x={sunX - 7} y={sunY - 5} width={14} height={10} fill={sky.sun} />
            <rect x={sunX - 6} y={sunY - 6} width={12} height={12} fill={sky.sun} />
            <rect x={sunX - 3} y={sunY - 4} width={3} height={2} fill="#ffffff" opacity={0.6} />
          </g>
        )}
        {sky.moon && (
          <g>
            <rect x={sunX - 4} y={8} width={8} height={10} fill="#f4f1d0" />
            <rect x={sunX - 5} y={9} width={10} height={8} fill="#f4f1d0" />
            <rect x={sunX - 1} y={9} width={6} height={8} fill="#111a40" />
          </g>
        )}
        {scene.clouds.map((c, i) => (
          <g key={i} style={{ animation: `drift ${c.dur}s linear ${c.delay}s infinite` }}>
            <rect x={0} y={c.y + 2} width={c.w} height={3} fill="#ffffff" opacity={tod === 'day' ? 0.9 : 0.35} />
            <rect x={3} y={c.y} width={c.w - 7} height={3} fill="#ffffff" opacity={tod === 'day' ? 0.9 : 0.35} />
          </g>
        ))}
        {scene.trees.map((t, i) => (
          <g key={i}>
            <rect x={t.x} y={horizon - t.hgt} width={1} height={t.hgt} fill={sky.shore} />
            <rect x={t.x - Math.floor(t.cw / 2)} y={horizon - t.hgt - 2} width={t.cw} height={3} fill={sky.shore} />
            <rect x={t.x - Math.floor(t.cw / 2) + 1} y={horizon - t.hgt - 3} width={t.cw - 2} height={1} fill={sky.shore} />
          </g>
        ))}
        {scene.shore.map((s) => <rect key={`a${s.x}`} x={s.x} y={s.top} width={1} height={horizon - s.top + 1} fill={sky.shore} />)}
        {scene.shore2.map((s) => <rect key={`b${s.x}`} x={s.x} y={s.top + 1} width={1} height={horizon - s.top} fill={sky.shore2} />)}
        <rect x={0} y={horizon + 1} width={w} height={h - horizon} fill={sky.water[0]} />
        <rect x={0} y={horizon + Math.round((h - horizon) * 0.55)} width={w} height={h} fill={sky.water[1]} />
        {(tod === 'dusk' || tod === 'dawn') && Array.from({ length: 7 }, (_, i) => (
          <rect key={i} x={sunX - 4 + (i % 2) * 2} y={horizon + 2 + i * 3} width={8 - (i % 3) * 2} height={1} fill={sky.glint} opacity={0.8} />
        ))}
        {scene.glints.map((g, i) => (
          <rect key={i} x={g.x} y={g.y} width={g.len} height={1} fill={sky.glint} style={{ animation: `shimmer-x ${2 + g.d}s steps(3) ${g.d}s infinite` }} />
        ))}
        {scene.pads.map((p, i) => (
          <g key={i}>
            <rect x={p.x} y={p.y} width={7} height={2} fill="#2f8a3a" />
            <rect x={p.x + 1} y={p.y - 1} width={5} height={1} fill="#3fae4a" />
            <rect x={p.x + 3} y={p.y} width={1} height={1} fill={sky.water[0]} />
            {p.flower && <rect x={p.x + 4} y={p.y - 2} width={2} height={2} fill="#ff79b6" />}
          </g>
        ))}
        {croc && (
          <g style={{ animation: 'bob 3s steps(4) infinite' }}>
            <g transform={`translate(${Math.round(w * 0.3)}, ${horizon + 4})`}>
              {peek.map((p) => <path key={p.color} d={p.d} fill={p.color} />)}
            </g>
            <rect x={Math.round(w * 0.3) - 2} y={horizon + 15} width={32} height={1} fill={sky.glint} opacity={0.5} />
          </g>
        )}
        {scene.reeds.map((rd, i) => (
          <g key={i}>
            <rect x={rd.x} y={h - rd.hgt} width={1} height={rd.hgt} fill={tod === 'night' ? '#0f2416' : '#1f5a2a'} />
            {i % 3 === 0 && <rect x={rd.x} y={h - rd.hgt - 3} width={1} height={3} fill="#7a5530" />}
          </g>
        ))}
        {scene.flies.map((f, i) => (
          <rect key={i} x={f.x} y={f.y} width={1} height={1} fill="#fff27a" style={{ animation: `firefly ${2 + f.d}s steps(3) ${f.d}s infinite` }} />
        ))}
      </svg>
      {children && <div className="relative h-full">{children}</div>}
    </div>
  )
})
