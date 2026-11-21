import { memo, useMemo, type CSSProperties } from 'react'
import { height, toPaths, width, type Grid, type Palette } from '../../lib/pixel'

interface Props {
  grid: Grid
  palette: Palette
  /** CSS px per art pixel. */
  scale?: number
  className?: string
  style?: CSSProperties
  title?: string
  flip?: boolean
}

/** Renders a pixel grid as crisp SVG (one path per colour). */
export const Sprite = memo(function Sprite({ grid, palette, scale = 3, className, style, title, flip }: Props) {
  const paths = useMemo(() => toPaths(grid, palette), [grid, palette])
  const w = width(grid), h = height(grid)
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={w * scale}
      height={h * scale}
      shapeRendering="crispEdges"
      className={className}
      style={{ ...(flip ? { transform: 'scaleX(-1)' } : null), ...style }}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {paths.map((p) => (
        <path key={p.color} d={p.d} fill={p.color} />
      ))}
    </svg>
  )
})
