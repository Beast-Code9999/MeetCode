// SPEC §33 🏠 Dens: a little pixel room for your critter. Furniture is bought with coins (cosmetics of type 'den'),
// placed by hand, and friends can drop by. All the art is drawn here with Px, like the critters.
import { Px } from './draw.ts'
import { outline, type Grid, type Palette } from './pixel.ts'

// ─────────────────────────────────────────────────────────── the room
export const ROOM_W = 200
export const ROOM_H = 120
/** wall above, floor below */
export const WALL_H = 62
export const MAX_ITEMS = 40

export type DenLayer = 'wall' | 'floor' | 'rug'
export interface Placed {
  /** cosmetic id, e.g. "den-desk" */
  i: string
  x: number
  y: number
  f?: boolean
}

export const DEN_PALETTE: Palette = {
  o: '#0b1a0f',
  A: '#b07a3e', a: '#73491f', n: '#8a5a2b', h: '#d39a5c',
  L: '#4cc96a', l: '#2b8a45', t: '#1e5e30',
  R: '#c8643c', r: '#8c3f22',
  w: '#f8f6ee', W: '#ffffff', Z: '#a8b1ba', z: '#5d6670', Q: '#23262f', q: '#3a404d', P: '#141821',
  C: '#3fe0f0', c: '#1f98a6', K: '#ffd23f', k: '#d39a14', D: '#ff73b3', d: '#c7407f', Y: '#ffec5c',
  U: '#4c8dff', u: '#2c55b8', V: '#9b6bff', v: '#6340c4', E: '#ef4b3f', e: '#a92b25', F: '#ffa12b',
  B: '#e8d6b0', b: '#c4ad80', G: '#f4c843', g: '#c9962a', H: '#ffe68c', I: '#7fd8ff', i: '#3fa7d6',
  // live bits, overridden per room: window sky (S top, s bottom), trophy (T, j)
  S: '#7fc8ff', s: '#cfeeff', T: '#c0c6cc', j: '#8a9299', X: '#ffd23f',
}

// ─────────────────────────────────────────────────────────── furniture art
const draw = (w: number, h: number, fn: (p: Px) => void): Grid => {
  const p = new Px(w, h)
  fn(p)
  return outline(p.grid())
}

const ART: Record<string, () => Grid> = {
  crate: () => draw(16, 12, (p) => {
    p.rect(0, 0, 15, 11, 'A'); p.rect(0, 0, 15, 1, 'h')
    for (const y of [4, 8]) p.rect(1, y, 14, y, 'a')
    p.rect(0, 0, 0, 11, 'n'); p.rect(15, 0, 15, 11, 'n')
  }),
  pot_plant: () => draw(12, 18, (p) => {
    p.ellipse(6, 5, 5, 5, 'L'); p.ellipse(4, 4, 2, 2, 'l'); p.ellipse(8, 7, 2, 2, 'l'); p.pts([[5, 2], [7, 3], [3, 6]], 't')
    p.rect(2, 10, 9, 17, 'R'); p.rect(1, 10, 10, 11, 'r'); p.rect(3, 13, 3, 16, 'r')
  }),
  poster_hello: () => draw(18, 22, (p) => {
    p.rect(0, 0, 17, 21, 'w'); p.rect(1, 1, 16, 20, 'Q')
    p.rect(3, 4, 8, 4, 'D'); p.rect(10, 4, 14, 4, 'C'); p.rect(5, 7, 12, 7, 'K'); p.rect(3, 10, 6, 10, 'L'); p.rect(8, 10, 13, 10, 'Z')
    p.rect(3, 15, 14, 17, 'l'); p.rect(4, 16, 13, 16, 'L')
  }),
  rug_round: () => draw(46, 10, (p) => {
    p.ellipse(23, 5, 23, 5, 'E'); p.ellipse(23, 5, 18, 3.6, 'K'); p.ellipse(23, 5, 12, 2.4, 'U'); p.ellipse(23, 5, 5, 1.2, 'w')
  }),
  rug_long: () => draw(64, 10, (p) => {
    p.rect(0, 0, 63, 9, 'V'); p.rect(2, 2, 61, 7, 'v')
    for (let x = 4; x < 60; x += 6) { p.rect(x, 4, x + 2, 5, 'Y') }
    for (let x = 0; x < 64; x += 2) { p.set(x, 0, 'w'); p.set(x, 9, 'w') }
  }),
  fern: () => draw(22, 30, (p) => {
    for (const [x0, y0, x1, y1] of [[11, 18, 2, 4], [11, 18, 20, 4], [11, 18, 11, 0], [11, 18, 0, 12], [11, 18, 21, 12], [11, 18, 6, 1], [11, 18, 16, 1]] as const) {
      p.line(x0, y0, x1, y1, 'L'); p.line(x0 + 1, y0, x1 + 1, y1 + 1, 'l')
    }
    p.rect(6, 19, 15, 29, 'B'); p.rect(5, 19, 16, 20, 'b'); p.rect(8, 23, 13, 24, 'b')
  }),
  cactus: () => draw(14, 24, (p) => {
    p.rect(5, 0, 8, 15, 'L'); p.rect(1, 5, 3, 10, 'L'); p.rect(3, 9, 5, 10, 'L'); p.rect(10, 3, 12, 8, 'L'); p.rect(8, 7, 10, 8, 'L')
    p.rect(7, 1, 7, 14, 'l'); p.pts([[5, 3], [8, 6], [5, 10], [1, 6], [12, 4]], 'w'); p.pts([[6, 0]], 'D')
    p.rect(3, 16, 10, 23, 'R'); p.rect(2, 16, 11, 17, 'r')
  }),
  lamp: () => draw(16, 40, (p) => {
    p.poly([[3, 0], [12, 0], [15, 10], [0, 10]], 'Y'); p.rect(1, 9, 14, 10, 'k'); p.rect(4, 1, 11, 2, 'H')
    p.rect(7, 11, 8, 36, 'z'); p.rect(3, 37, 12, 39, 'Q')
  }),
  poster_bigo: () => draw(20, 24, (p) => {
    p.rect(0, 0, 19, 23, 'B'); p.rect(1, 1, 18, 22, 'w')
    p.line(2, 20, 17, 20, 'Q'); p.line(2, 20, 2, 3, 'Q')
    p.line(3, 19, 16, 4, 'E'); p.line(3, 19, 16, 12, 'F'); p.line(3, 19, 16, 18, 'L')
    p.pts([[15, 2], [16, 2], [17, 2]], 'Q')
  }),
  clock: () => draw(14, 14, (p) => {
    p.ellipse(7, 7, 7, 7, 'A'); p.ellipse(7, 7, 5.6, 5.6, 'w')
    p.pts([[7, 2], [12, 7], [7, 12], [2, 7]], 'Q'); p.line(7, 7, 7, 4, 'Q'); p.line(7, 7, 10, 7, 'E')
  }),
  shelf: () => draw(28, 14, (p) => {
    p.rect(0, 11, 27, 12, 'A'); p.rect(0, 11, 27, 11, 'h'); p.rect(3, 13, 4, 13, 'a'); p.rect(23, 13, 24, 13, 'a')
    p.rect(2, 4, 6, 10, 'E'); p.rect(7, 6, 8, 8, 'E')
    p.rect(11, 5, 15, 10, 'U'); p.rect(16, 7, 17, 9, 'U'); p.rect(12, 6, 14, 6, 'w')
    p.rect(20, 1, 22, 10, 'L'); p.rect(23, 3, 25, 10, 'K')
  }),
  lights: () => draw(60, 10, (p) => {
    for (let x = 0; x < 60; x++) p.set(x, Math.round(2 + 3 * Math.sin((x / 60) * Math.PI * 3) ** 2), 'l')
    const cols = ['K', 'D', 'C', 'L', 'F']
    for (let i = 0; i < 12; i++) { const x = 2 + i * 5; const y = Math.round(2 + 3 * Math.sin((x / 60) * Math.PI * 3) ** 2) + 1; p.rect(x, y, x + 1, y + 2, cols[i % 5]) }
  }),
  window: () => draw(36, 30, (p) => {
    p.rect(0, 0, 35, 29, 'w'); p.rect(2, 2, 33, 25, 'S'); p.rect(2, 14, 33, 25, 's')
    p.rect(17, 2, 18, 25, 'w'); p.rect(2, 13, 33, 13, 'w')
    p.rect(4, 18, 9, 22, 'l'); p.rect(25, 19, 31, 22, 'l'); p.rect(0, 26, 35, 29, 'B'); p.rect(0, 26, 35, 26, 'b')
  }),
  beanbag: () => draw(28, 20, (p) => {
    p.ellipse(14, 12, 14, 8, 'D'); p.ellipse(14, 9, 9, 6, 'D'); p.ellipse(10, 7, 4, 3, 'W', (c) => c === 'D')
    p.ellipse(14, 16, 13, 3.5, 'd', (c) => c === 'D')
  }),
  chair: () => draw(22, 34, (p) => {
    p.rect(4, 0, 17, 18, 'Q'); p.rect(6, 2, 15, 16, 'E'); p.rect(9, 4, 12, 14, 'Q')
    p.rect(2, 18, 19, 21, 'Q'); p.rect(3, 18, 18, 19, 'q'); p.rect(0, 14, 2, 19, 'q'); p.rect(19, 14, 21, 19, 'q')
    p.rect(10, 22, 11, 29, 'z'); p.rect(2, 30, 19, 31, 'z'); p.pts([[2, 32], [10, 32], [19, 32]], 'Q')
  }),
  bookshelf: () => draw(30, 46, (p) => {
    p.rect(0, 0, 29, 45, 'a'); p.rect(2, 2, 27, 43, 'n')
    for (const y of [14, 28, 42]) p.rect(1, y, 28, y + 1, 'A')
    const cols = ['E', 'U', 'L', 'K', 'V', 'D', 'F', 'C']
    for (const [row, top] of [[0, 3], [1, 17], [2, 31]] as const) {
      let x = 3
      for (let i = 0; x < 26; i++) {
        const bw = 2 + ((i * 7 + row * 3) % 3), bh = 8 + ((i * 5 + row) % 3)
        const c = cols[(i + row * 3) % cols.length]
        p.rect(x, top + 11 - bh, Math.min(26, x + bw - 1), top + 10, c); x += bw + (i % 4 === 3 ? 2 : 0)
      }
    }
  }),
  desk: () => draw(46, 36, (p) => {
    p.rect(12, 0, 35, 15, 'Q'); p.rect(14, 2, 33, 13, 'P')
    p.rect(16, 4, 20, 4, 'D'); p.rect(22, 4, 27, 4, 'C'); p.rect(18, 6, 25, 6, 'K'); p.rect(18, 8, 22, 8, 'L'); p.rect(16, 10, 23, 10, 'Z'); p.rect(25, 10, 26, 10, 'W')
    p.rect(22, 16, 25, 19, 'q'); p.rect(18, 19, 29, 19, 'q')
    p.rect(14, 20, 31, 20, 'Z'); p.rect(34, 18, 37, 20, 'w')
    p.rect(2, 18, 9, 19, 'w'); p.rect(3, 15, 8, 18, 'E'); p.rect(9, 16, 10, 17, 'E')
    p.rect(0, 21, 45, 23, 'A'); p.rect(0, 21, 45, 21, 'h')
    p.rect(1, 24, 3, 35, 'a'); p.rect(42, 24, 44, 35, 'a'); p.rect(30, 24, 41, 31, 'n'); p.rect(34, 27, 37, 27, 'K')
  }),
  neon: () => draw(40, 16, (p) => {
    p.rect(0, 0, 39, 15, 'P')
    p.line(5, 7, 9, 3, 'D'); p.line(5, 8, 9, 12, 'D'); p.line(17, 13, 22, 2, 'C'); p.line(34, 7, 30, 3, 'D'); p.line(34, 8, 30, 12, 'D')
  }),
  bed: () => draw(58, 30, (p) => {
    p.rect(0, 0, 5, 29, 'a'); p.rect(1, 1, 4, 3, 'h'); p.rect(52, 10, 57, 29, 'a')
    p.rect(5, 14, 52, 22, 'w'); p.rect(6, 9, 18, 14, 'W'); p.rect(6, 13, 18, 14, 'Z')
    p.rect(19, 10, 52, 21, 'U'); p.rect(19, 10, 52, 11, 'I'); for (let x = 22; x < 52; x += 6) p.rect(x, 14, x + 2, 16, 'u')
    p.rect(5, 23, 52, 25, 'n'); p.rect(6, 26, 8, 29, 'a'); p.rect(49, 26, 51, 29, 'a')
  }),
  aquarium: () => draw(40, 34, (p) => {
    p.rect(0, 0, 39, 23, 'i'); p.rect(1, 1, 38, 4, 'I'); p.rect(0, 0, 39, 0, 'Z')
    p.rect(1, 19, 38, 22, 'B'); p.rect(4, 12, 5, 19, 'L'); p.rect(6, 14, 7, 19, 'l'); p.rect(33, 10, 34, 19, 'L')
    p.ellipse(16, 10, 4, 2, 'Z'); p.poly([[20, 10], [24, 7], [24, 13]], 'Z'); p.set(14, 9, 'Q')
    p.ellipse(27, 15, 2.5, 1.5, 'F'); p.poly([[29, 15], [31, 13], [31, 17]], 'F'); p.set(26, 15, 'Q')
    p.pts([[10, 6], [11, 3], [29, 8]], 'W')
    p.rect(0, 24, 39, 33, 'Q'); p.rect(2, 26, 37, 31, 'q')
  }),
  trophy: () => draw(30, 44, (p) => {
    p.rect(0, 0, 29, 43, 'a'); p.rect(2, 2, 27, 41, 'q'); p.rect(1, 21, 28, 22, 'A')
    p.rect(9, 4, 20, 12, 'T'); p.rect(7, 5, 8, 9, 'T'); p.rect(21, 5, 22, 9, 'T'); p.rect(10, 5, 11, 10, 'W'); p.rect(19, 5, 20, 11, 'j')
    p.rect(13, 13, 16, 16, 'T'); p.rect(10, 17, 19, 20, 'j')
    p.ellipse(8, 32, 4, 4, 'G'); p.rect(7, 36, 9, 40, 'E'); p.ellipse(21, 32, 4, 4, 'Z'); p.rect(20, 36, 22, 40, 'U')
    p.pts([[7, 31], [20, 31]], 'H')
  }),
  server: () => draw(26, 50, (p) => {
    p.rect(0, 0, 25, 49, 'Q'); p.rect(2, 2, 23, 47, 'P')
    for (let y = 4; y < 46; y += 6) { p.rect(3, y, 22, y + 4, 'q'); p.pts([[5, y + 2]], 'L'); p.pts([[8, y + 2]], y % 12 ? 'K' : 'C'); p.rect(12, y + 2, 20, y + 2, 'z') }
  }),
  arcade: () => draw(30, 52, (p) => {
    p.poly([[2, 0], [27, 0], [29, 51], [0, 51]], 'V'); p.rect(3, 1, 26, 7, 'K'); p.rect(5, 3, 24, 5, 'E')
    p.rect(5, 10, 24, 25, 'P'); p.rect(7, 12, 22, 23, 'u'); p.rect(12, 15, 14, 17, 'Y'); p.rect(17, 18, 19, 20, 'D'); p.rect(8, 21, 21, 21, 'L')
    p.rect(3, 27, 26, 31, 'v'); p.rect(7, 28, 8, 29, 'E'); p.rect(7, 27, 8, 27, 'Q'); p.rect(17, 28, 18, 29, 'C'); p.rect(21, 28, 22, 29, 'K')
    p.rect(11, 37, 18, 41, 'Q'); p.rect(14, 38, 15, 40, 'K')
  }),
  statue: () => draw(32, 46, (p) => {
    p.rect(4, 36, 27, 45, 'Z'); p.rect(2, 34, 29, 36, 'Z'); p.rect(4, 39, 27, 39, 'z'); p.rect(10, 41, 21, 42, 'G')
    p.ellipse(16, 24, 11, 10, 'G'); p.ellipse(16, 11, 9, 8, 'G'); p.rect(15, 15, 30, 21, 'G'); p.rect(15, 21, 29, 23, 'g')
    p.pts([[18, 16], [21, 16], [24, 16], [27, 16]], 'w'); p.ellipse(12, 8, 2, 2, 'w'); p.set(12, 8, 'Q'); p.set(19, 8, 'Q')
    p.ellipse(12, 22, 4, 6, 'H', (c) => c === 'G'); p.poly([[9, 2], [12, 0], [15, 3]], 'K'); p.poly([[16, 3], [20, 0], [22, 4]], 'K')
  }),
}

// ─────────────────────────────────────────────────────────── wall + floor styles
export interface Surface { id: string; name: string; base: string; draw: (p: Px, w: number, h: number) => void }

export const WALLS: Record<string, Surface> = {
  wood: { id: 'wood', name: 'Timber', base: '#8a5a2b', draw: (p, w, h) => { for (let x = 0; x < w; x += 10) p.rect(x, 0, x, h - 1, 'a'); for (let y = 6; y < h; y += 17) for (let x = 4; x < w; x += 20) p.set(x + (y % 3), y, 'a') } },
  mint: { id: 'mint', name: 'Mint paint', base: '#9fd8c0', draw: (p, w, h) => { p.rect(0, h - 14, w - 1, h - 13, 'w'); p.rect(0, h - 12, w - 1, h - 1, 'c') } },
  brick: { id: 'brick', name: 'Red brick', base: '#b3523a', draw: (p, w, h) => { for (let y = 0; y < h; y += 6) { p.rect(0, y, w - 1, y, 'B'); for (let x = (y / 6) % 2 ? 0 : 6; x < w; x += 12) p.rect(x, y, x, y + 5, 'B') } } },
  leafy: { id: 'leafy', name: 'Jungle paper', base: '#2f6b44', draw: (p, w, h) => { for (let y = 4; y < h; y += 14) for (let x = (y % 28 ? 10 : 2); x < w; x += 18) { p.ellipse(x, y, 3, 2, 'L'); p.line(x - 2, y + 1, x + 2, y - 1, 't') } } },
  stars: { id: 'stars', name: 'Night sky', base: '#1b1f4a', draw: (p, w, h) => { for (let i = 0; i < 70; i++) { const x = (i * 53) % w, y = (i * 29) % h; p.set(x, y, i % 5 ? 'w' : 'K'); if (i % 9 === 0) p.pts([[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]], 'Y') } p.ellipse(w - 24, 12, 6, 6, 'H'); p.ellipse(w - 21, 10, 5, 5, '.', (c) => c === 'H') } },
}
export const FLOORS: Record<string, Surface> = {
  planks: { id: 'planks', name: 'Floorboards', base: '#a46b35', draw: (p, w, h) => { for (let y = 0; y < h; y += 6) { p.rect(0, y, w - 1, y, 'a'); for (let x = (y * 7) % 40; x < w; x += 40) p.rect(x, y, x, y + 5, 'a') } } },
  carpet: { id: 'carpet', name: 'Teal carpet', base: '#2f8f8a', draw: (p, w, h) => { for (let i = 0; i < 160; i++) p.set((i * 37) % w, (i * 13) % h, 'c') } },
  tiles: { id: 'tiles', name: 'Checker tiles', base: '#f0ead8', draw: (p, w, h) => { for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) if ((x + y) / 8 % 2) p.rect(x, y, x + 7, y + 7, 'Q') } },
  grass: { id: 'grass', name: 'Indoor lawn', base: '#5cbf4a', draw: (p, w, h) => { for (let i = 0; i < 220; i++) { const x = (i * 41) % w, y = (i * 17) % h; p.rect(x, y, x, y + 1, i % 3 ? 'l' : 'H') } } },
}
export const WALL_IDS = Object.keys(WALLS)
export const FLOOR_IDS = Object.keys(FLOORS)
/** owned by everyone */
export const FREE_SURFACES = new Set(['wall-wood', 'floor-planks'])

export function surfaceGrid(kind: 'wall' | 'floor', id: string): { grid: Grid; base: string } {
  const s = (kind === 'wall' ? WALLS : FLOORS)[id] ?? (kind === 'wall' ? WALLS.wood : FLOORS.planks)
  const h = kind === 'wall' ? WALL_H : ROOM_H - WALL_H
  const p = new Px(ROOM_W, h)
  s.draw(p, ROOM_W, h)
  return { grid: p.grid(), base: s.base }
}

// ─────────────────────────────────────────────────────────── the catalogue
export interface DenItem {
  /** cosmetic id */
  id: string
  art: string
  name: string
  layer: DenLayer
  /** 0 = starter, owned by everyone */
  price: number
  blurb: string
}

const item = (art: string, name: string, layer: DenLayer, price: number, blurb: string): DenItem => ({ id: `den-${art}`, art, name, layer, price, blurb })

/** Keep prices in sync with the 'den' rows in supabase/schema.sql (a test checks). */
export const DEN_ITEMS: DenItem[] = [
  item('crate', 'Milk crate', 'floor', 0, 'Every den starts somewhere.'),
  item('pot_plant', 'Pot plant', 'floor', 0, 'Water it with commits.'),
  item('poster_hello', 'Hello World poster', 'wall', 0, 'Where it all began.'),
  item('fern', 'Big fern', 'floor', 30, 'Tropical vibes.'),
  item('poster_bigo', 'Big-O poster', 'wall', 35, 'O(1) on the bottom, as it should be.'),
  item('cactus', 'Cactus', 'floor', 35, 'Low maintenance, like a good hash map.'),
  item('rug_round', 'Round rug', 'rug', 40, 'Ties the room together.'),
  item('clock', 'Wall clock', 'wall', 40, 'Always time for one more problem.'),
  item('lamp', 'Floor lamp', 'floor', 45, 'For late-night grinding.'),
  item('shelf', 'Mug shelf', 'wall', 45, 'Coffee-powered.'),
  item('lights', 'Fairy lights', 'wall', 55, 'Instant cosy.'),
  item('rug_long', 'Runner rug', 'rug', 60, 'Long, like your streak.'),
  item('window', 'Window', 'wall', 60, 'Shows the real Darwin sky.'),
  item('beanbag', 'Beanbag', 'floor', 70, 'Flop zone.'),
  item('chair', 'Gaming chair', 'floor', 80, '+10 speed (not really).'),
  item('bookshelf', 'Bookshelf', 'floor', 90, 'Full of algorithm books you totally read.'),
  item('desk', 'Coding desk', 'floor', 120, 'Battle station, with snacks.'),
  item('neon', 'Neon </> sign', 'wall', 150, 'Glows in the dark.'),
  item('bed', 'Comfy bed', 'floor', 150, 'Dream in recursion.'),
  item('aquarium', 'Barra tank', 'floor', 200, 'Two fish named Big and O.'),
  item('trophy', 'Trophy cabinet', 'floor', 250, 'The cup takes your rank colour.'),
  item('server', 'Server rack', 'floor', 300, 'Blinky lights, zero uptime worries.'),
  item('arcade', 'Arcade cabinet', 'floor', 500, 'High score: you.'),
  item('statue', 'Golden Chomp statue', 'floor', 800, 'The ultimate flex.'),
]
export const DEN_BY_ID = new Map(DEN_ITEMS.map((d) => [d.id, d]))
export const STARTERS = DEN_ITEMS.filter((d) => d.price === 0).map((d) => d.id)
/** wall/floor styles are sold too: cosmetic ids "wall-brick", "floor-tiles" */
export const SURFACE_PRICES: Record<string, number> = { 'wall-wood': 0, 'wall-mint': 40, 'wall-brick': 60, 'wall-leafy': 80, 'wall-stars': 120, 'floor-planks': 0, 'floor-carpet': 50, 'floor-tiles': 60, 'floor-grass': 80 }

const cache = new Map<string, Grid>()
export function denArt(art: string): Grid {
  let g = cache.get(art)
  if (!g) {
    g = (ART[art] ?? ART.crate)()
    cache.set(art, g)
  }
  return g
}
export const artSize = (art: string) => {
  const g = denArt(art)
  return { w: g[0]?.length ?? 0, h: g.length }
}

// ─────────────────────────────────────────────────────────── placement rules
/** Keep an item inside its zone: wall things on the wall, floor things standing on the floor. */
export function clampPlace(p: Placed): Placed {
  const d = DEN_BY_ID.get(p.i)
  if (!d) return p
  const { w, h } = artSize(d.art)
  const x = Math.round(Math.min(Math.max(p.x, 0), ROOM_W - w))
  let y: number
  if (d.layer === 'wall') y = Math.min(Math.max(p.y, 2), WALL_H - h - 2)
  else {
    // floor items: feet between the skirting and the front edge; rugs lie flat on the floor
    const minY = d.layer === 'rug' ? WALL_H + 4 : WALL_H + 6 - h
    y = Math.min(Math.max(p.y, minY), ROOM_H - h - 1)
  }
  return { ...p, x, y: Math.round(y), ...(p.f ? { f: true } : {}) }
}

/** Default spot for something new: wall items high up, floor items in the middle. */
export function newSpot(id: string, taken: Placed[]): Placed {
  const d = DEN_BY_ID.get(id)
  const { w, h } = artSize(d?.art ?? 'crate')
  const n = taken.length
  const x = Math.round(ROOM_W / 2 - w / 2 + ((n % 5) - 2) * 14)
  const y = d?.layer === 'wall' ? 10 : d?.layer === 'rug' ? ROOM_H - 20 : ROOM_H - h - 8
  return clampPlace({ i: id, x, y })
}

/** Draw order: wall stuff, then rugs, then floor items back-to-front (by their feet). */
export function drawOrder(items: Placed[]): Placed[] {
  const rank = (p: Placed) => {
    const d = DEN_BY_ID.get(p.i)
    if (!d) return 0
    if (d.layer === 'wall') return 0
    if (d.layer === 'rug') return 1000 + p.y
    return 2000 + p.y + artSize(d.art).h
  }
  return [...items].sort((a, b) => rank(a) - rank(b))
}

/** What the server will accept (mirrors save_den): known, owned, unique, ≤ MAX_ITEMS, in bounds. */
export function cleanLayout(items: Placed[], owned: Set<string>): Placed[] {
  const seen = new Set<string>()
  const out: Placed[] = []
  for (const p of items) {
    const d = DEN_BY_ID.get(p.i)
    if (!d || seen.has(p.i) || !(d.price === 0 || owned.has(p.i))) continue
    seen.add(p.i)
    out.push(clampPlace(p))
    if (out.length >= MAX_ITEMS) break
  }
  return out
}

/** A brand-new den: the three starters, already arranged. */
export const STARTER_LAYOUT: Placed[] = [
  { i: 'den-poster_hello', x: 40, y: 18 },
  { i: 'den-crate', x: 128, y: 96 },
  { i: 'den-pot_plant', x: 152, y: 89 },
]

/** Trophy cup colours by tier (Hatchling stone → Legend gold): [cup, shade] */
export const TROPHY_COLORS: [string, string][] = [
  ['#c0c6cc', '#8a9299'], ['#ffe066', '#c9a81e'], ['#ffb347', '#c47a12'], ['#a3e635', '#65a30d'],
  ['#b18cff', '#7c4fd6'], ['#67c7ff', '#2c8fd0'], ['#ffd23f', '#d39a14'],
]
