// Procedural pixel drawing: a tiny canvas + shapes + auto shading + a shared eye/expression system.
// Every critter (croc, roo, kookaburra, …) is drawn with these so expressions stay consistent.
import type { Grid } from './pixel.ts'

export class Px {
  a: string[][]
  w: number
  h: number
  constructor(w: number, h: number) {
    this.w = w
    this.h = h
    this.a = Array.from({ length: h }, () => Array<string>(w).fill('.'))
  }
  get(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.a[y][x] : '.'
  }
  set(x: number, y: number, c: string) {
    x = Math.round(x)
    y = Math.round(y)
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.a[y][x] = c
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: string, only?: (cur: string) => boolean) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry
        if (dx * dx + dy * dy <= 1 && (!only || only(this.get(x, y)))) this.set(x, y, c)
      }
  }
  rect(x0: number, y0: number, x1: number, y1: number, c: string, only?: (cur: string) => boolean) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!only || only(this.get(x, y))) this.set(x, y, c)
  }
  /** Fill a polygon (pixel centres inside). */
  poly(pts: [number, number][], c: string, only?: (cur: string) => boolean) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        const px = x + 0.5, py = y + 0.5
        let inside = false
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j]
          if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside
        }
        if (inside && (!only || only(this.get(x, y)))) this.set(x, y, c)
      }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: string) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c)
  }
  pts(list: [number, number][], c: string) {
    for (const [x, y] of list) this.set(x, y, c)
  }
  /** Paste another grid ('.' is transparent). */
  paste(g: Grid, ox: number, oy: number, skip = '.') {
    g.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] !== '.' && row[x] !== skip) this.set(ox + x, oy + y, row[x])
    })
  }
  grid(): Grid {
    return this.a.map((r) => r.join(''))
  }
}

/** Top edges catch the light (H), bottom/back edges fall into shade (g). Only touches body pixels 'G'. */
export function shade(p: Px, backX = 3) {
  const src = p.a.map((r) => [...r])
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++) {
      if (src[y][x] !== 'G') continue
      const up = y > 0 ? src[y - 1][x] : '.'
      const down = y < p.h - 1 ? src[y + 1][x] : '.'
      const left = x > 0 ? src[y][x - 1] : '.'
      if (up === '.' || up === 'S') p.a[y][x] = 'H'
      else if (down === '.' || (left === '.' && x < backX + 2)) p.a[y][x] = 'g'
    }
}

export type Eye = 'open' | 'blink' | 'happy' | 'sad' | 'angry' | 'wide' | 'sleep' | 'wink' | 'dead'
export type Mouth = 'smile' | 'grin' | 'open' | 'chomp' | 'flat' | 'o'

export interface HeadOpts {
  eye?: Eye
  mouth?: Mouth
  blush?: boolean
  tear?: boolean
}

/**
 * One eye at (ex, ey). `s` scales it (1 = croc-sized).
 * `face` = which side is the *inner* side (towards the snout/nose): brows and lashes use it.
 * `look` = where the pupil points (defaults to `face`). Side-on critters use face = look = 1;
 * front-facing ones (frog, crab) pass face = +1 / -1 for left / right eye and a shared `look`.
 */
export function drawEye(p: Px, ex: number, ey: number, eye: Eye, s = 1, face = 1, look = face) {
  const r = (n: number) => Math.round(n * s)
  const lx = look >= 0 ? 1 : -1
  const white = () => p.ellipse(ex + 0.2 * s, ey, 3.2 * s, 3.5 * s, 'W')
  switch (eye) {
    case 'open':
      white()
      p.ellipse(ex + 1.3 * s * look, ey + 0.4 * s, Math.max(1.05, 1.7 * s), Math.max(1.2, 2.2 * s), 'P')
      p.set(ex + r(1) * lx, ey - r(1), 'W')
      break
    case 'wide':
      white()
      p.ellipse(ex + 0.9 * s * look, ey + 0.3 * s, Math.max(0.8, 1.1 * s), Math.max(0.9, 1.3 * s), 'P')
      break
    case 'sad':
      white()
      p.ellipse(ex + 0.8 * s * look, ey + 1.6 * s, Math.max(1, 1.7 * s), Math.max(1.1, 1.9 * s), 'P')
      p.set(ex, ey + r(1), 'W')
      p.pts([[ex - r(3) * face, ey - r(2)], [ex - r(2) * face, ey - r(3)], [ex - r(1) * face, ey - r(3)], [ex, ey - r(4)], [ex + r(1) * face, ey - r(4)]], 'X')
      break
    case 'angry':
      white()
      p.ellipse(ex + 1.2 * s * look, ey + 0.8 * s, Math.max(1, 1.5 * s), Math.max(1.1, 1.8 * s), 'P')
      p.line(ex - r(3) * face, ey - r(4), ex + r(3) * face, ey - r(1), 'X')
      break
    case 'blink':
    case 'sleep':
      p.line(ex - r(2), ey + r(1), ex + r(2), ey + r(1), 'X')
      p.set(ex + r(3) * face, ey, 'X')
      if (eye === 'sleep') p.pts([[ex - r(1), ey + r(2)], [ex + r(1), ey + r(2)]], 'X')
      break
    case 'happy':
      p.pts([[ex - r(2), ey + r(1)], [ex - r(1), ey], [ex, ey - r(1)], [ex + r(1), ey - r(1)], [ex + r(2), ey], [ex + r(3), ey + r(1)]], 'X')
      break
    case 'wink':
      p.pts([[ex - r(2), ey], [ex - r(1), ey + r(1)], [ex, ey + r(1)], [ex + r(1), ey + r(1)], [ex + r(2), ey + r(1)], [ex + r(3), ey]], 'X')
      break
    case 'dead':
      p.line(ex - r(2), ey - r(2), ex + r(2), ey + r(2), 'X')
      p.line(ex - r(2), ey + r(2), ex + r(2), ey - r(2), 'X')
      break
  }
}

export function tearAt(p: Px, x: number, y: number) {
  p.pts([[x, y], [x, y + 1], [x - 1, y + 2]], 'I')
}
