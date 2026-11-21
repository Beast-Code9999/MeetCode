// Tiny pixel-art engine. A sprite is a grid of characters ('.' = transparent); a palette maps
// characters to colours, so one drawing can be re-skinned (croc skins!) by swapping palettes.
// Pure data + functions — no React — so scripts can render sprite sheets too.

export type Grid = string[]
export type Palette = Record<string, string>

export interface Layer {
  grid: Grid
  x?: number
  y?: number
}

export const width = (g: Grid) => Math.max(0, ...g.map((r) => r.length))
export const height = (g: Grid) => g.length

/** Normalise ragged rows to a rectangle. */
export function rect(g: Grid): Grid {
  const w = width(g)
  return g.map((r) => r.padEnd(w, '.'))
}

/** Stack layers onto a w×h canvas (later layers win; '.' never overwrites). */
export function compose(w: number, h: number, layers: Layer[]): Grid {
  const out = Array.from({ length: h }, () => Array<string>(w).fill('.'))
  for (const layer of layers) {
    // integer offsets only: a fractional index would write an array *property* and silently drop pixels
    const { grid } = layer, x = Math.round(layer.x ?? 0), y = Math.round(layer.y ?? 0)
    grid.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        const ch = row[rx]
        const cx = x + rx, cy = y + ry
        if (ch !== '.' && ch !== ' ' && cx >= 0 && cy >= 0 && cx < w && cy < h) out[cy][cx] = ch
      }
    })
  }
  return out.map((r) => r.join(''))
}

/** Grow the canvas by 1px and draw an outline around every opaque pixel (4-neighbour, optional diagonals). */
export function outline(g: Grid, ch = 'o', diagonal = false): Grid {
  const src = rect(g)
  const w = width(src) + 2, h = src.length + 2
  const at = (x: number, y: number) => (y >= 1 && y <= src.length && x >= 1 && x <= w - 2 ? src[y - 1][x - 1] : '.')
  const out: string[] = []
  for (let y = 0; y < h; y++) {
    let row = ''
    for (let x = 0; x < w; x++) {
      const c = at(x, y)
      if (c !== '.') {
        row += c
        continue
      }
      const n = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)]
      if (diagonal) n.push(at(x - 1, y - 1), at(x + 1, y - 1), at(x - 1, y + 1), at(x + 1, y + 1))
      row += n.some((v) => v !== '.' && v !== ch) ? ch : '.'
    }
    out.push(row)
  }
  return out
}

export const flipX = (g: Grid): Grid => rect(g).map((r) => [...r].reverse().join(''))

/** Replace characters (e.g. swap eye pixels for an expression). */
export const recolor = (g: Grid, map: Record<string, string>): Grid => g.map((r) => [...r].map((c) => map[c] ?? c).join(''))

/** Overwrite specific rows: patch(grid, { 3: '..XX..' }) — '.' in the patch keeps the original pixel. */
export function patch(g: Grid, rows: Record<number, string>): Grid {
  return g.map((row, y) => {
    const p = rows[y]
    if (p === undefined) return row
    const chars = [...row.padEnd(Math.max(row.length, p.length), '.')]
    for (let x = 0; x < p.length; x++) if (p[x] !== '.') chars[x] = p[x] === '_' ? '.' : p[x]
    return chars.join('')
  })
}

export interface PathRun {
  color: string
  d: string
}

/** Convert a grid to one SVG path per colour, merging horizontal runs. */
export function toPaths(g: Grid, palette: Palette): PathRun[] {
  const byColor = new Map<string, string[]>()
  g.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const ch = row[x]
      if (ch === '.' || ch === ' ') {
        x++
        continue
      }
      let len = 1
      while (x + len < row.length && row[x + len] === ch) len++
      const color = palette[ch]
      if (color && color !== 'transparent') {
        const parts = byColor.get(color) ?? []
        parts.push(`M${x} ${y}h${len}v1h-${len}z`)
        byColor.set(color, parts)
      }
      x += len
    }
  })
  return [...byColor].map(([color, parts]) => ({ color, d: parts.join('') }))
}

/** Render to RGBA pixels (used by the sprite-sheet preview script). */
export function toRGBA(g: Grid, palette: Palette): { w: number; h: number; data: Uint8Array } {
  const r = rect(g)
  const w = width(r), h = r.length
  const data = new Uint8Array(w * h * 4)
  r.forEach((row, y) => {
    for (let x = 0; x < w; x++) {
      const c = palette[row[x]]
      if (!c || c === 'transparent') continue
      const hex = c.replace('#', '')
      const i = (y * w + x) * 4
      data[i] = parseInt(hex.slice(0, 2), 16)
      data[i + 1] = parseInt(hex.slice(2, 4), 16)
      data[i + 2] = parseInt(hex.slice(4, 6), 16)
      data[i + 3] = 255
    }
  })
  return { w, h, data }
}

/** Deterministic PRNG for procedural pixel scenes. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

export function hashString(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
