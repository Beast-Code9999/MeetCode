// SPEC §26.2 Critter homes: every species lives somewhere in the Top End. Scenery is generated once per
// (biome, size, seed) as plain rectangles in *base* colours; the scene lights them for the time of day.
import { rng } from './pixel'

/** far = distant (fades into the horizon haze), mid = scenery, near = foreground, glow = emits light (not shaded) */
export type Layer = 'far' | 'mid' | 'near' | 'glow'

export interface Prim {
  x: number
  y: number
  w: number
  h: number
  /** hex, or a sky token: $w0 / $w1 (water), $glint, $hz (horizon colour) */
  c: string
  l?: Layer
  o?: number
  /** CSS animation shorthand */
  a?: string
  /** only drawn after dark (windows, glow worms) */
  dark?: boolean
}

export type BiomeId = 'billabong' | 'outback' | 'gumwoods' | 'escarpment' | 'rainforest' | 'estuary' | 'mudflat' | 'grassland' | 'treetops'

export interface BiomeScene {
  horizon: number
  water: boolean
  far: Prim[]
  ground: Prim[]
  mid: Prim[]
  near: Prim[]
  /** where the critter peeks out (top-left of its head) */
  peek: { x: number; y: number }
  /** what hides the bottom of the peeking head */
  cover: (x: number, y: number, w: number) => Prim[]
  /** birds in the treetops are cockatoos */
  birds: string
}

export const BIOMES: Record<BiomeId, { name: string; blurb: string }> = {
  billabong: { name: 'Billabong', blurb: 'Lily pads, reeds and a mangrove shore' },
  outback: { name: 'Red Centre', blurb: 'Red sand, spinifex and a lonely mesa' },
  gumwoods: { name: 'Gum Woodland', blurb: 'Ghost gums and long grass' },
  escarpment: { name: 'Escarpment', blurb: 'Sandstone cliffs and a plunge pool' },
  rainforest: { name: 'Monsoon Forest', blurb: 'Vines, ferns and a waterfall' },
  estuary: { name: 'Estuary', blurb: 'Mangrove roots, a tinny and the city lights' },
  mudflat: { name: 'Mudflats', blurb: 'Low tide, crab holes and shells' },
  grassland: { name: 'Savanna', blurb: 'Spear grass and magnetic termite mounds' },
  treetops: { name: 'Treetops', blurb: 'High in the canopy' },
}

export const BIOME_BY_SPECIES: Record<string, BiomeId> = {
  croc: 'billabong', roo: 'outback', kooka: 'gumwoods', frilly: 'escarpment', frog: 'rainforest',
  barra: 'estuary', crab: 'mudflat', python: 'grassland', cocky: 'treetops',
}
export const biomeFor = (species?: string | null): BiomeId => BIOME_BY_SPECIES[species ?? 'croc'] ?? 'billabong'

type R = () => number
const P = (x: number, y: number, w: number, h: number, c: string, l: Layer = 'mid', extra: Partial<Prim> = {}): Prim => ({ x: Math.round(x), y: Math.round(y), w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)), c, l, ...extra })
const int = (r: R, a: number, b: number) => a + Math.floor(r() * (b - a + 1))

/** Random-walk skyline heights (one per column). */
function walk(r: R, w: number, min: number, max: number, start: number, jump = 0.6): number[] {
  let t = start
  return Array.from({ length: w }, () => {
    t = Math.max(min, Math.min(max, t + (r() < 0.5 ? -1 : 1) * (r() < jump ? 1 : 0)))
    return t
  })
}

/** Columns rising `heights` above `base`, merged into runs of equal height (fewer rects). */
function ridge(heights: number[], base: number, c: string, l: Layer, x0 = 0): Prim[] {
  const out: Prim[] = []
  let start = 0
  for (let x = 1; x <= heights.length; x++) {
    if (x === heights.length || heights[x] !== heights[start]) {
      const hh = heights[start]
      if (hh > 0) out.push(P(x0 + start, base - hh, x - start, hh + 1, c, l))
      start = x
    }
  }
  return out
}

function waterGround(w: number, h: number, H: number): Prim[] {
  return [P(0, H + 1, w, h - H, '$w0', 'mid'), P(0, H + Math.round((h - H) * 0.55), w, h, '$w1', 'mid')]
}

function glints(r: R, w: number, h: number, H: number, n: number): Prim[] {
  return Array.from({ length: n }, () => {
    const d = r() * 3
    return P(int(r, 0, w - 1), H + 2 + int(r, 0, Math.max(0, h - H - 4)), 2 + int(r, 0, 4), 1, '$glint', 'glow', { a: `shimmer-x ${2 + d}s steps(3) ${d}s infinite` })
  })
}

function lilyPad(x: number, y: number, flower: boolean): Prim[] {
  return [P(x, y, 7, 2, '#2f8a3a'), P(x + 1, y - 1, 5, 1, '#3fae4a'), P(x + 3, y, 1, 1, '$w0'), ...(flower ? [P(x + 4, y - 2, 2, 2, '#ff79b6')] : [])]
}

function reeds(r: R, w: number, h: number): Prim[] {
  const out: Prim[] = []
  const xs = [...Array.from({ length: 9 }, (_, i) => i * 2 + int(r, 0, 1)), ...Array.from({ length: 9 }, (_, i) => w - 20 + i * 2 + int(r, 0, 1))]
  xs.forEach((x, i) => {
    const hh = 8 + int(r, 0, 12)
    out.push(P(x, h - hh, 1, hh, '#1f5a2a', 'near'))
    if (i % 3 === 0) out.push(P(x, h - hh - 3, 1, 3, '#7a5530', 'near'))
  })
  return out
}

/** Round-ish blob of leaves. */
function blob(r: R, cx: number, cy: number, rw: number, rh: number, c: string, hi: string, l: Layer = 'mid'): Prim[] {
  const out: Prim[] = []
  for (let y = -rh; y <= rh; y++) {
    const half = Math.round(rw * Math.sqrt(Math.max(0, 1 - (y * y) / (rh * rh + 0.01))))
    if (half > 0) out.push(P(cx - half, cy + y, half * 2, 1, c, l))
  }
  for (let i = 0; i < rw; i++) out.push(P(cx + int(r, -rw + 1, rw - 2), cy + int(r, -rh, 0), 1, 1, hi, l))
  return out
}

function tuft(x: number, y: number, c: string, d: string, l: Layer = 'near'): Prim[] {
  return [P(x, y + 2, 7, 2, c, l), P(x + 1, y + 1, 5, 1, c, l), P(x, y, 1, 2, d, l), P(x + 3, y - 1, 1, 3, d, l), P(x + 6, y, 1, 2, d, l), P(x + 2, y + 1, 1, 1, d, l), P(x + 5, y + 1, 1, 1, d, l)]
}

function speckle(r: R, n: number, x0: number, y0: number, w: number, hh: number, colors: string[], l: Layer = 'mid'): Prim[] {
  return Array.from({ length: n }, () => P(x0 + int(r, 0, w - 1), y0 + int(r, 0, Math.max(0, hh - 1)), int(r, 1, 3), 1, colors[int(r, 0, colors.length - 1)], l))
}

// ─────────────────────────────────────────────────────────── the nine homes

function billabong(r: R, w: number, h: number): BiomeScene {
  const H = Math.round(h * 0.62)
  const far: Prim[] = []
  for (let i = 0; i < Math.round(w / 22); i++) {
    const x = int(r, 0, w - 1), th = 6 + int(r, 0, 8), cw = 5 + int(r, 0, 4)
    far.push(P(x, H - th, 1, th, '#2f6a3a'), P(x - (cw >> 1), H - th - 2, cw, 3, '#2f6a3a'), P(x - (cw >> 1) + 1, H - th - 3, cw - 2, 1, '#2f6a3a'))
  }
  const mid = [...ridge(walk(r, w, 1, 9, 4), H, '#2f6a3a', 'mid'), ...ridge(walk(r, w, 0, 5, 2, 0.5), H + 1, '#3f8048', 'mid')]
  const pads = Array.from({ length: Math.round(w / 34) }, () => lilyPad(int(r, 0, w - 8), H + 5 + int(r, 0, Math.max(0, h - H - 10)), r() < 0.5)).flat()
  return {
    horizon: H, water: true, far, ground: [...waterGround(w, h, H), ...glints(r, w, h, H, 34)], mid: [...mid, ...pads], near: reeds(r, w, h),
    peek: { x: Math.round(w * 0.3), y: H + 4 }, cover: () => [], birds: '#1d2a22',
  }
}

function outback(r: R, w: number, h: number): BiomeScene {
  const H = Math.round(h * 0.6)
  const far: Prim[] = [...ridge(walk(r, w, 0, 3, 1, 0.4), H, '#9c5a52', 'far')]
  // the mesa: flat top, stepped shoulders
  const mx = Math.round(w * 0.56), mw = Math.round(w * 0.3), mh = Math.max(7, Math.round(H * 0.3))
  for (let i = 0; i < 4; i++) far.push(P(mx - i * 2, H - mh + i * 2 + 1, mw + i * 4, mh - i * 2, i === 0 ? '#b5482a' : '#a7432a', 'far'))
  far.push(P(mx + 2, H - mh + 3, mw - 4, 1, '#c95d34', 'far'), P(mx + 4, H - mh + 6, mw - 10, 1, '#8f3a22', 'far'))
  const ground = [P(0, H + 1, w, h - H, '#c2562c'), P(0, H + Math.round((h - H) * 0.55), w, h, '#a8441f'), ...speckle(r, Math.round(w / 2), 0, H + 1, w, h - H, ['#d8733f', '#8f3a1b', '#d26a37'])]
  // a desert oak
  const tx = Math.round(w * 0.14)
  const mid: Prim[] = [P(tx, H - 13, 2, 15, '#e9e4d6'), P(tx + 1, H - 13, 1, 15, '#c9c3b2'), P(tx - 4, H - 11, 5, 1, '#e9e4d6'), P(tx + 2, H - 9, 5, 1, '#e9e4d6'),
    ...blob(r, tx - 4, H - 14, 5, 2, '#6f8a4a', '#8fa85e'), ...blob(r, tx + 5, H - 12, 5, 2, '#6f8a4a', '#8fa85e'), ...blob(r, tx + 1, H - 17, 4, 2, '#6f8a4a', '#8fa85e')]
  for (let i = 0; i < 5; i++) mid.push(P(int(r, 0, w - 4), H + int(r, 2, h - H - 3), int(r, 2, 4), 2, '#8a3a20'))
  const near: Prim[] = []
  for (let i = 0; i < Math.round(w / 12); i++) near.push(...tuft(int(r, 0, w - 7), int(r, H + 3, h - 4), '#c9b25a', '#9c8a3c'))
  return { horizon: H, water: false, far, ground, mid, near, peek: { x: Math.round(w * 0.32), y: H + 2 }, cover: (x, y, cw) => [...tuft(x - 3, y, '#c9b25a', '#9c8a3c'), ...tuft(x + cw - 5, y + 1, '#c9b25a', '#9c8a3c'), ...tuft(x + (cw >> 1) - 3, y + 1, '#d4bd62', '#9c8a3c')], birds: '#3a2418' }
}

function ghostGum(r: R, x: number, top: number, base: number): Prim[] {
  const out = [P(x, top, 3, base - top, '#ece8dc'), P(x + 2, top, 1, base - top, '#c9c3b2'), P(x - 1, base - 2, 5, 2, '#ece8dc')]
  for (let y = top + 6; y < base - 8; y += int(r, 5, 9)) {
    const dir = r() < 0.5 ? -1 : 1, len = int(r, 4, 8)
    for (let i = 1; i <= len; i++) out.push(P(x + 1 + dir * i, y - Math.floor(i / 2), 1, 1, '#ece8dc'))
    out.push(...blob(r, x + 1 + dir * (len + 2), y - (len >> 1) - 1, 5, 2, '#5f8a3f', '#7fa857'))
  }
  out.push(...blob(r, x + 1, top, 8, 4, '#5f8a3f', '#7fa857'), ...blob(r, x - 5, top + 3, 5, 2, '#4d7434', '#6a9448'), ...blob(r, x + 7, top + 2, 5, 3, '#4d7434', '#6a9448'))
  return out
}

function gumwoods(r: R, w: number, h: number): BiomeScene {
  const H = Math.round(h * 0.62)
  const far = [...ridge(walk(r, w, 3, 10, 6, 0.45), H, '#4f7f6a', 'far'), ...ridge(walk(r, w, 1, 5, 3, 0.5), H, '#3f6e3c', 'mid')]
  const ground = [P(0, H + 1, w, h - H, '#6e8f3a'), P(0, H + Math.round((h - H) * 0.5), w, h, '#5b7a2e'), ...speckle(r, Math.round(w / 2.5), 0, H + 1, w, h - H, ['#8aa84a', '#b08a4a', '#4f6e28'])]
  const mid: Prim[] = []
  // small trees mid-distance, then two big ghost gums framing the scene
  for (let i = 0; i < Math.round(w / 40); i++) {
    const x = int(r, 10, w - 10)
    mid.push(P(x, H - 6, 1, 7, '#d8d2c2'), ...blob(r, x, H - 8, 4, 2, '#4f7a38', '#6a9448'))
  }
  mid.push(...ghostGum(r, Math.round(w * 0.07), 2, h - 2), ...ghostGum(r, Math.round(w * 0.86), 4, h - 4))
  const near: Prim[] = []
  for (let i = 0; i < Math.round(w / 10); i++) near.push(...tuft(int(r, 0, w - 7), int(r, H + 4, h - 4), '#4f6e28', '#3d5a1f'))
  for (let i = 0; i < Math.round(w / 25); i++) near.push(P(int(r, 0, w - 1), int(r, H + 3, h - 2), 1, 1, '#ffd84a', 'near'))
  return { horizon: H, water: false, far, ground, mid, near, peek: { x: Math.round(w * 0.32), y: H + 2 }, cover: (x, y, cw) => [...tuft(x - 2, y, '#4f6e28', '#3d5a1f'), ...tuft(x + cw - 5, y, '#5b7a2e', '#3d5a1f'), ...tuft(x + (cw >> 1) - 3, y + 1, '#4f6e28', '#3d5a1f')], birds: '#1d2a22' }
}

function pandanus(r: R, x: number, base: number, hh: number): Prim[] {
  const top = base - hh
  const out = [P(x, top, 1, hh, '#7a5a3a'), P(x - 1, base - 3, 3, 3, '#7a5a3a')]
  for (let i = 0; i < 7; i++) {
    const dx = i - 3
    for (let k = 1; k <= 4; k++) out.push(P(x + dx * k, top - 2 + Math.abs(dx) * k * 0.5 - (k === 1 ? 1 : 0), 1, 1, i % 2 ? '#7f9a3a' : '#9ab84a'))
  }
  out.push(...blob(r, x, top + 1, 2, 1, '#c86a2a', '#e08a3a'))
  return out
}

function escarpment(r: R, w: number, h: number): BiomeScene {
  const H = Math.round(h * 0.64)
  const tops = walk(r, w, Math.round(H * 0.42), Math.round(H * 0.62), Math.round(H * 0.5), 0.35)
  const far: Prim[] = [...ridge(walk(r, w, 0, 3, 1, 0.4), H - Math.round(H * 0.5), '#8a6a7a', 'far'), ...ridge(tops, H, '#b8592a', 'mid')]
  // sandstone strata: only where the cliff is (runs of columns tall enough)
  for (let y = 3; y < H * 0.62; y += 3) {
    let x = 0
    while (x < w) {
      if (tops[x] > y) {
        const x0 = x
        while (x < w && tops[x] > y) x++
        far.push(P(x0, H - y, x - x0, 1, y % 6 ? '#9a4520' : '#d27a3a', 'mid'))
      } else x++
    }
  }
  for (let i = 0; i < Math.round(w / 9); i++) { const x = int(r, 0, w - 1); far.push(P(x, H - tops[x] + 2, 1, int(r, 3, tops[x] - 2), '#7a3518', 'mid')) }
  // the falls
  const fx = Math.round(w * 0.66), ftop = H - tops[fx]
  far.push(P(fx, ftop, 4, H - ftop + 1, '#dff4ff', 'mid'), P(fx + 1, ftop, 2, H - ftop + 1, '#a8d8f0', 'mid', { a: 'shimmer-x 1.2s steps(2) infinite' }))
  for (let y = ftop + 2; y < H; y += 3) far.push(P(fx + (y % 2), y, 2, 1, '#ffffff', 'glow', { o: 0.8, a: `shimmer-x ${0.8 + (y % 3) * 0.2}s steps(2) infinite` }))
  const ground = [...waterGround(w, h, H), ...glints(r, w, h, H, 22), P(fx - 4, H + 1, 12, 2, '#ffffff', 'glow', { o: 0.5, a: 'shimmer-x 1.6s steps(3) infinite' })]
  const mid: Prim[] = []
  for (const [bx, bw] of [[0, Math.round(w * 0.22)], [Math.round(w * 0.82), Math.round(w * 0.18)]]) {
    mid.push(P(bx, H - 1, bw, h - H + 1, '#9a4f26'), P(bx, H - 1, bw, 1, '#c2703a'), ...speckle(r, bw, bx, H, bw, h - H, ['#7a3a1c', '#b55e2e']))
  }
  mid.push(...pandanus(r, Math.round(w * 0.08), H, 12), ...pandanus(r, Math.round(w * 0.92), H, 15))
  const near: Prim[] = []
  for (let i = 0; i < 4; i++) { const x = int(r, 0, w - 8); near.push(P(x, h - 4, int(r, 6, 10), 4, '#8a4422', 'near'), P(x + 1, h - 5, int(r, 3, 6), 1, '#a85a2e', 'near')) }
  return { horizon: H, water: true, far, ground, mid, near, peek: { x: Math.round(w * 0.4), y: H + 3 }, cover: () => [], birds: '#2a1a14' }
}

function rainforest(r: R, w: number, h: number): BiomeScene {
  const H = Math.round(h * 0.6)
  const far: Prim[] = []
  for (let i = 0; i < Math.round(w / 22); i++) far.push(...blob(r, int(r, 0, w), H - int(r, 14, Math.round(H * 0.62)), int(r, 4, 7), int(r, 2, 3), '#1f4a24', '#2f6a30', 'mid'))
  far.push(...ridge(walk(r, w, 8, Math.round(H * 0.5), 12, 0.7), H, '#1f4a24', 'mid'), ...ridge(walk(r, w, 3, 10, 6, 0.6), H, '#2f6a2e', 'mid'))
  for (let i = 0; i < Math.round(w / 3); i++) far.push(P(int(r, 0, w - 1), H - int(r, 2, 16), 1, 1, '#3f8a3a', 'mid'))
  const fx = Math.round(w * 0.22)
  const mid: Prim[] = [P(fx, H - 14, 3, 15, '#dff4ff'), P(fx + 1, H - 14, 1, 15, '#9fd2ec', 'mid', { a: 'shimmer-x 1s steps(2) infinite' }), P(fx - 3, H - 15, 9, 2, '#4a4a3a'), P(fx - 2, H, 8, 1, '#ffffff', 'glow', { o: 0.6, a: 'shimmer-x 1.4s steps(3) infinite' }),
    P(0, H - 3, w, 3, '#ffffff', 'glow', { o: 0.12 })]
  const pads = Array.from({ length: Math.round(w / 40) }, () => lilyPad(int(r, 30, w - 8), H + 5 + int(r, 0, Math.max(0, h - H - 10)), r() < 0.4)).flat()
  const near: Prim[] = []
  for (let i = 0; i < Math.round(w / 14); i++) { // vines hanging from the canopy
    const x = int(r, 0, w - 1), len = int(r, 4, Math.round(H * 0.5))
    near.push(P(x, 0, 1, len, '#2f6a2a', 'near'))
    for (let y = 3; y < len; y += 4) near.push(P(x + (y % 8 ? 1 : -1), y, 1, 1, '#4f9a3a', 'near'))
  }
  for (const side of [0, 1]) { // ferns in the corners
    const cx = side ? w - 8 : 8
    for (let f = -3; f <= 3; f++) for (let k = 0; k < 8; k++) near.push(P(cx + f * k * 0.6, h - k * (1 - Math.abs(f) * 0.12), 1, 1, k % 2 ? '#4f9a3a' : '#6fbf4a', 'near'))
  }
  return { horizon: H, water: true, far, ground: [...waterGround(w, h, H), ...glints(r, w, h, H, 18)], mid: [...mid, ...pads], near, peek: { x: Math.round(w * 0.45), y: H + 4 }, cover: () => [], birds: '#1a2a1a' }
}

function mangrove(r: R, x0: number, x1: number, base: number, top: number): Prim[] {
  const out: Prim[] = []
  for (let x = x0; x < x1; x += int(r, 4, 6)) { // arching prop roots
    const hh = int(r, 3, 6)
    for (let k = 0; k < hh; k++) out.push(P(x + (k > hh / 2 ? 1 : 0), base - k, 1, 1, '#5a4030'))
    out.push(P(x, base - hh, 3, 1, '#5a4030'))
  }
  for (let x = x0; x < x1; x += 5) out.push(...blob(r, x + 2, top + int(r, 0, 3), 5, 3, '#3a6a34', '#4f8a40'))
  return out
}

function estuary(r: R, w: number, h: number): BiomeScene {
  const H = Math.round(h * 0.58)
  const far: Prim[] = ridge(walk(r, w, 1, 4, 2, 0.5), H, '#2f5a3a', 'far')
  // the city across the harbour, lights on after dark
  let x = Math.round(w * 0.66)
  while (x < w * 0.9) {
    const bw = int(r, 3, 6), bh = int(r, 4, 10)
    far.push(P(x, H - bh, bw, bh, '#5a6a80', 'far'))
    for (let y = H - bh + 1; y < H - 1; y += 2) for (let wx = x + 1; wx < x + bw - 1; wx += 2) if (r() < 0.55) far.push(P(wx, y, 1, 1, '#ffd77a', 'glow', { dark: true }))
    x += bw + int(r, 0, 1)
  }
  const tx = Math.round(w * 0.58), ty = H + 6
  const mid: Prim[] = [...mangrove(r, 0, Math.round(w * 0.2), H + 4, H - 8), ...mangrove(r, Math.round(w * 0.88), w, H + 3, H - 7)]
  // a tinny with a fishing line
  const boat = [P(tx, ty, 12, 2, '#8a9098'), P(tx + 1, ty + 2, 10, 1, '#6a7078'), P(tx + 1, ty - 1, 10, 1, '#c8ccd0'), P(tx + 7, ty - 4, 2, 3, '#e8643a'), P(tx + 7, ty - 5, 2, 1, '#f4d6b0')]
  for (let k = 1; k < 7; k++) boat.push(P(tx + 9 + k, ty - 5 - Math.round(k * 0.6), 1, 1, '#3a3a3a'))
  boat.push(P(tx + 15, ty - 8, 1, 9, '#e8f0ff', 'mid', { o: 0.5 }))
  return { horizon: H, water: true, far, ground: [...waterGround(w, h, H), ...glints(r, w, h, H, 46)], mid: [...mid, ...boat.map((p) => ({ ...p, a: 'bob 4s steps(4) infinite' }))], near: [], peek: { x: Math.round(w * 0.32), y: H + 5 }, cover: () => [], birds: '#1d2a30' }
}

function crab(x: number, y: number, dur: number, delay: number): Prim[] {
  const a = `scuttle ${dur}s steps(6) ${delay}s infinite alternate`
  return [P(x, y, 3, 2, '#d2452e', 'mid', { a }), P(x - 1, y - 1, 1, 1, '#e8644a', 'mid', { a }), P(x + 3, y - 1, 1, 1, '#e8644a', 'mid', { a }), P(x, y + 2, 1, 1, '#9a2e1e', 'mid', { a }), P(x + 2, y + 2, 1, 1, '#9a2e1e', 'mid', { a })]
}

function mudflat(r: R, w: number, h: number): BiomeScene {
  const H = Math.round(h * 0.55)
  const far = [...ridge(walk(r, w, 2, 6, 4, 0.55), H, '#2f5a34', 'far'), P(0, H + 1, w, 3, '$w0', 'mid'), ...glints(r, w, H + 5, H, 12)]
  const top = H + 4
  const ground = [P(0, top, w, h - top, '#6b4a32'), P(0, top + Math.round((h - top) * 0.5), w, h, '#5a3c27')]
  for (let i = 0; i < Math.round(w / 14); i++) ground.push(P(int(r, 0, w - 12), int(r, top + 2, h - 3), int(r, 6, 14), 1, '$w0', 'mid', { o: 0.55 }))
  ground.push(...speckle(r, Math.round(w / 3), 0, top, w, h - top, ['#7d5a3e', '#4e3322']))
  const mid: Prim[] = []
  for (let i = 0; i < Math.round(w / 9); i++) mid.push(P(int(r, 0, w - 2), int(r, top + 2, h - 2), 2, 1, '#2e1f14'))
  for (let i = 0; i < Math.round(w / 3); i++) mid.push(P(int(r, 0, w - 1), int(r, top, h - 4), 1, int(r, 1, 3), '#4a3a2a'))
  for (let i = 0; i < 4; i++) mid.push(...crab(int(r, 10, w - 20), int(r, top + 4, h - 4), 3 + r() * 3, -r() * 4))
  const near: Prim[] = [...mangrove(r, Math.round(w * 0.86), w, h - 1, h - 12)]
  for (let i = 0; i < 6; i++) near.push(P(int(r, 0, w - 3), int(r, top + 3, h - 2), 2, 1, '#f0e0c8', 'near'))
  return { horizon: H, water: false, far, ground, mid, near, peek: { x: Math.round(w * 0.36), y: top + 1 }, cover: (x, y, cw) => [P(x - 3, y + 2, cw + 6, 3, '#6b4a32', 'near'), P(x - 1, y + 1, cw + 2, 1, '#7d5a3e', 'near')], birds: '#2a2a2a' }
}

function grassland(r: R, w: number, h: number): BiomeScene {
  const H = Math.round(h * 0.6)
  const far: Prim[] = ridge(walk(r, w, 0, 2, 1, 0.3), H, '#6b6a3a', 'far')
  for (let i = 0; i < Math.round(w / 8); i++) far.push(...blob(r, int(r, 0, w), H - int(r, 2, 4), int(r, 2, 4), int(r, 1, 2), '#5a6e3a', '#6e8448', 'far'))
  const ground = [P(0, H + 1, w, h - H, '#c9a24a'), P(0, H + Math.round((h - H) * 0.5), w, h, '#b08a35'), ...speckle(r, Math.round(w / 2), 0, H + 1, w, h - H, ['#d9b85a', '#a07a2e'])]
  const mid: Prim[] = []
  // magnetic termite mounds: thin slabs, all facing the same way
  for (let i = 0; i < 6; i++) {
    const x = Math.round(w * (0.5 + i * 0.075)) + int(r, -2, 2), mh = int(r, 8, Math.round(H * 0.45)), base = H + int(r, 1, 4)
    for (let k = 0; k < mh; k++) { // tapered, lumpy slab
      const t = k / mh, mw = Math.max(2, Math.round(5 - t * 3 + (k % 3 === 0 ? 1 : 0)))
      mid.push(P(x - (mw >> 1), base - k, mw, 1, '#b8743a'), P(x - (mw >> 1) + mw - 1, base - k, 1, 1, '#96582a'))
    }
    mid.push(P(x - 3, base - 1, 7, 2, '#a8642e'))
  }
  const cx = Math.round(w * 0.15), ch = Math.round(H * 0.4) // one big cathedral mound
  for (let k = 0; k < ch; k++) mid.push(P(cx - Math.round((ch - k) * 0.22), H - k, Math.round((ch - k) * 0.44) + 2, 1, k % 4 ? '#a8642e' : '#c27a3e'))
  const near: Prim[] = []
  for (let i = 0; i < Math.round(w * 0.7); i++) {
    const x = int(r, 0, w - 1), bh = int(r, 3, 11)
    near.push(P(x, h - bh, 1, bh, i % 3 ? '#d9b85a' : '#a8873a', 'near', i % 5 === 0 ? { a: `sway ${2.5 + (i % 4) * 0.4}s steps(2) infinite` } : {}))
  }
  return { horizon: H, water: false, far, ground, mid, near, peek: { x: Math.round(w * 0.34), y: H + 2 }, cover: (x, y, cw) => Array.from({ length: cw + 6 }, (_, i) => P(x - 3 + i, y + 2 - (i % 3), 1, 6 + (i % 3), i % 2 ? '#d9b85a' : '#c9a24a', 'near')), birds: '#2a2418' }
}

function treetops(r: R, w: number, h: number): BiomeScene {
  const H = Math.round(h * 0.8)
  const far = [...ridge(walk(r, w, 2, 6, 3, 0.6), H, '#4f7a5a', 'far')]
  for (let i = 0; i < Math.round(w / 16); i++) far.push(...blob(r, int(r, 0, w), H - int(r, 1, 3), int(r, 4, 7), int(r, 2, 3), '#46714a', '#5a8a5a', 'far'))
  const ground = [P(0, H, w, h - H, '#4a7a34'), ...speckle(r, Math.round(w / 1.5), 0, H, w, h - H, ['#5f9440', '#3a6229', '#6faa4a'])]
  const mid: Prim[] = []
  for (let i = 0; i < 5; i++) mid.push(...blob(r, Math.round(w * (0.62 + i * 0.09)), H - int(r, 6, Math.round(H * 0.3)), int(r, 6, 10), int(r, 4, 7), '#4f8a3a', '#6faa4a'))
  // a branch to perch on
  const bx1 = Math.round(w * 0.5), by = H - 8
  for (let x = 0; x < bx1; x++) mid.push(P(x, by + Math.round((bx1 - x) * 0.12), 1, 2, x % 9 ? '#6a4a2e' : '#7f5a38'))
  mid.push(...blob(r, bx1 + 3, by - 1, 5, 3, '#4f8a3a', '#6faa4a'), ...blob(r, Math.round(bx1 * 0.5), by + 2, 4, 2, '#4f8a3a', '#6faa4a'))
  const near = [...blob(r, 6, h - 3, 12, 6, '#3a6229', '#4f8a3a', 'near'), ...blob(r, w - 4, h - 2, 10, 5, '#3a6229', '#4f8a3a', 'near')]
  return { horizon: H, water: false, far, ground, mid, near, peek: { x: Math.round(w * 0.3), y: by - 7 }, cover: (x, y, cw) => blob(r, x + (cw >> 1), y + 6, (cw >> 1) + 3, 3, '#4f8a3a', '#6faa4a', 'near'), birds: '#f4f4ee' }
}

const BUILDERS: Record<BiomeId, (r: R, w: number, h: number) => BiomeScene> = { billabong, outback, gumwoods, escarpment, rainforest, estuary, mudflat, grassland, treetops }

export function buildBiome(id: BiomeId, w: number, h: number, seed: number): BiomeScene {
  return (BUILDERS[id] ?? billabong)(rng(seed * 7919 + id.length), w, h)
}
