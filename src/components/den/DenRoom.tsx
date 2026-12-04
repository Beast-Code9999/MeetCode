import { memo, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { useCrocLook } from '../../hooks/useEquipped'
import { useSky } from '../../hooks/useSky'
import type { CrocUser } from '../../lib/cosmetics'
import { artSize, DEN_BY_ID, DEN_PALETTE, denArt, drawOrder, ROOM_H, ROOM_W, surfaceGrid, TROPHY_COLORS, WALL_H, type Placed } from '../../lib/den'
import { toPaths, type Grid, type Palette } from '../../lib/pixel'
import { tierIndex } from '../../lib/ranking'
import { critterMascot, critterPalette } from '../../lib/sprites'

/** One grid as SVG paths, inside the room's coordinate space. */
const Art = memo(function Art({ grid, palette }: { grid: Grid; palette: Palette }) {
  const paths = useMemo(() => toPaths(grid, palette), [grid, palette])
  return <>{paths.map((p) => <path key={p.color} d={p.d} fill={p.color} />)}</>
})

const Surface = memo(function Surface({ kind, id }: { kind: 'wall' | 'floor'; id: string }) {
  const { grid, base } = useMemo(() => surfaceGrid(kind, id), [kind, id])
  const y = kind === 'wall' ? 0 : WALL_H
  return (
    <g transform={`translate(0 ${y})`}>
      <rect width={ROOM_W} height={grid.length} fill={base} />
      <Art grid={grid} palette={DEN_PALETTE} />
    </g>
  )
})

/** Your critter pottering about the floor (asleep at night). */
function Resident({ user }: { user: CrocUser }) {
  const look = useCrocLook(user)
  const sky = useSky()
  const night = sky.hour >= 23 || sky.hour < 6
  const grid = useMemo(() => critterMascot(look.species, night ? { eye: 'sleep', mouth: 'flat' } : { eye: 'happy', mouth: 'grin' }, look.hat), [look.species, look.hat, night])
  const palette = useMemo(() => critterPalette(look.species, look.skin), [look.species, look.skin])
  const w = grid[0]?.length ?? 0, h = grid.length
  const scale = 0.62
  const [pos, setPos] = useState({ x: ROOM_W / 2 - (w * scale) / 2, left: false })
  useEffect(() => {
    if (night) return
    const t = setInterval(() => {
      setPos((p) => {
        const x = 8 + Math.random() * (ROOM_W - w * scale - 16)
        return { x, left: x < p.x }
      })
    }, 4200)
    return () => clearInterval(t)
  }, [night, w])
  const y = ROOM_H - h * scale - 3
  return (
    <g style={{ transform: `translate(${pos.x}px, ${y}px)`, transition: 'transform 3.2s ease-in-out' }} data-resident>
      <g transform={pos.left ? `translate(${w * scale} 0) scale(${-scale} ${scale})` : `scale(${scale})`}>
        <Art grid={grid} palette={palette} />
      </g>
      {night && <text x={w * scale - 4} y={2} fontSize={7} fill="#e0f2fe" className="font-arcade" style={{ animation: 'zzz 2.4s infinite' }}>z</text>}
    </g>
  )
}

interface Props {
  layout: Placed[]
  wall: string
  floor: string
  owner: CrocUser
  editing?: boolean
  selected?: string | null
  onSelect?: (id: string | null) => void
  onMove?: (id: string, x: number, y: number) => void
  className?: string
}

/**
 * SPEC §33 🏠 A den, drawn as one crisp SVG (200×120 art pixels). Wall things hang on the wall, rugs lie on the floor,
 * everything else stands on it, back to front. In edit mode you drag things around; they snap into their zone.
 */
export function DenRoom({ layout, wall, floor, owner, editing, selected, onSelect, onMove, className = '' }: Props) {
  const sky = useSky()
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null)
  // live bits: the window shows today's sky, the trophy cup takes the owner's tier colour
  const palette = useMemo<Palette>(() => {
    const [cup, shade] = TROPHY_COLORS[Math.max(0, tierIndex(owner.mp ?? 0))] ?? TROPHY_COLORS[0]
    return { ...DEN_PALETTE, S: sky.bands[0] ?? DEN_PALETTE.S, s: sky.bands[sky.bands.length - 1] ?? DEN_PALETTE.s, T: cup, j: shade }
  }, [sky.bands, owner.mp])
  const ordered = useMemo(() => drawOrder(layout), [layout])

  const toRoom = (e: RPointerEvent) => {
    const svg = svgRef.current
    const m = svg?.getScreenCTM()
    if (!svg || !m) return { x: 0, y: 0 }
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    return { x: pt.x, y: pt.y }
  }

  return (
    <svg ref={svgRef} viewBox={`0 0 ${ROOM_W} ${ROOM_H}`} shapeRendering="crispEdges" className={`block w-full touch-none select-none ${className}`}
      style={{ aspectRatio: `${ROOM_W} / ${ROOM_H}`, borderRadius: 14, maxWidth: `calc(64vh * ${ROOM_W / ROOM_H})`, marginInline: 'auto' }} role="img" aria-label="Den"
      onPointerMove={(e) => {
        const d = drag.current
        if (!d || !onMove) return
        const p = toRoom(e)
        onMove(d.id, Math.round(p.x - d.dx), Math.round(p.y - d.dy))
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerLeave={() => (drag.current = null)}
      onPointerDown={(e) => {
        if (editing && e.target === e.currentTarget) onSelect?.(null)
      }}>
      <Surface kind="wall" id={wall} />
      <Surface kind="floor" id={floor} />
      {/* skirting board + a soft shadow where the wall meets the floor */}
      <rect y={WALL_H - 2} width={ROOM_W} height={3} fill="#4a2a12" />
      <rect y={WALL_H + 1} width={ROOM_W} height={3} fill="#000" opacity={0.18} />
      {sky.dark && <rect width={ROOM_W} height={ROOM_H} fill="#0b1030" opacity={0.28} pointerEvents="none" />}
      {ordered.map((p) => {
        const d = DEN_BY_ID.get(p.i)
        if (!d) return null
        const { w, h } = artSize(d.art)
        const sel = editing && selected === p.i
        return (
          <g key={p.i} transform={`translate(${p.x} ${p.y})`} data-den-item={p.i}
            className={editing ? 'cursor-grab active:cursor-grabbing' : undefined}
            onPointerDown={editing ? (e) => {
              e.stopPropagation()
              const at = toRoom(e)
              drag.current = { id: p.i, dx: at.x - p.x, dy: at.y - p.y }
              svgRef.current?.setPointerCapture(e.pointerId)
              onSelect?.(p.i)
            } : undefined}>
            {editing && <rect width={w} height={h} fill="transparent" />}
            <g transform={p.f ? `translate(${w} 0) scale(-1 1)` : undefined}>
              <Art grid={denArt(d.art)} palette={palette} />
            </g>
            {sel && <rect x={-1.5} y={-1.5} width={w + 3} height={h + 3} fill="none" stroke="#ffd23f" strokeWidth={1} strokeDasharray="2 1.5" shapeRendering="geometricPrecision" />}
            {d.art === 'neon' && sky.dark && <rect width={w} height={h} fill="#ff73b3" opacity={0.12} />}
          </g>
        )
      })}
      <Resident user={owner} />
    </svg>
  )
}
