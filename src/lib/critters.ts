// The MeetCode cast: Chomp the croc is the mascot, and every player picks their own Top End critter.
// Each species is drawn procedurally (shapes → shading → outline) with the shared eye/expression system,
// and declares where hats sit so the evolution hats fit everyone.
import { drawEye, Px, shade, tearAt, type HeadOpts, type Mouth } from './draw.ts'
import { drawBody as crocBodyGrid, drawHead as crocHeadGrid, HEAD as CROC_HEAD } from './croc.ts'
import { outline, type Grid, type Palette } from './pixel.ts'

export interface Anchors {
  /** hat centre x + top-of-head y, in raw head coords */
  domeX: number
  domeTop: number
  /** eye centre (visors / sunnies) */
  eyeX: number
  eyeY: number
}

export interface Species {
  id: string
  name: string
  emoji: string
  blurb: string
  defaultName: string
  /** natural colours for the semantic body pixels (+ any extras) */
  palette: Palette
  /** which body pixels a skin recolours (signature features keep their natural colour) */
  skinKeys: string[]
  anchors: Anchors
  head: (o: HeadOpts) => Grid
  /** outlined body sprite + where the (outlined) head's top-left sits in it */
  body: (o: HeadOpts, legFrame: number) => { grid: Grid; hx: number; hy: number }
}

const isG = (c: string) => c === 'G'
const lifted = (m: Mouth | undefined) => (m === 'chomp' ? 2 : m === 'open' ? 1 : 0)

/** Paste a raw head onto a body canvas, then outline everything. */
function assemble(p: Px, head: Grid, hx: number, hy: number) {
  p.paste(head, hx, hy)
  return { grid: outline(p.grid()), hx, hy }
}

// ───────────────────────────────────────────── 🐊 croc (Chomp)
const croc: Species = {
  id: 'croc',
  name: 'Saltwater Croc',
  emoji: '🐊',
  blurb: 'Apex predator of the billabong. Chomps bugs for breakfast.',
  defaultName: 'Chomp',
  palette: { G: '#5cbf4a', g: '#3a8a2f', H: '#9ae06a', S: '#2c6b25', B: '#ece6a8', b: '#c8c07c' },
  skinKeys: ['G', 'g', 'H', 'S', 'B', 'b'],
  anchors: { domeX: CROC_HEAD.domeX, domeTop: CROC_HEAD.domeTop, eyeX: CROC_HEAD.eyeX, eyeY: CROC_HEAD.eyeY },
  head: (o) => crocHeadGrid(o),
  body: (o, f) => ({ grid: crocBodyGrid(o, f), hx: 45, hy: 5 }),
}

// ───────────────────────────────────────────── 🦘 wallaby
function rooHeadRaw({ eye = 'open', mouth = 'smile', blush, tear }: HeadOpts = {}) {
  const p = new Px(26, 24)
  p.ellipse(6.5, 7.5, 2.5, 6.2, 'G')
  p.ellipse(11.5, 6.5, 2.7, 6.3, 'G')
  p.ellipse(10, 16, 7.3, 6.4, 'G')
  p.ellipse(18.5, 17.6, 6.2, 4.3, 'G')
  shade(p, 1)
  p.ellipse(11.6, 7.4, 1.2, 4, 'D')
  p.ellipse(6.6, 8.4, 0.9, 3.4, 'D')
  p.ellipse(18.2, 19.8, 5.2, 2.1, 'B', (c) => c !== '.')
  p.ellipse(9.5, 20.6, 4.2, 1.6, 'B', (c) => c !== '.')
  p.pts([[22, 15], [23, 15], [24, 15], [23, 16], [24, 16]], 'N')
  if (mouth === 'open' || mouth === 'chomp') {
    p.ellipse(20.5, 19.8, 2.4, mouth === 'chomp' ? 1.9 : 1.4, 'm')
    p.line(19, 18.6, 22, 18.6, 'X')
    p.pts([[20, 19], [21, 19]], 'T')
  } else if (mouth === 'o') {
    p.ellipse(21, 19.5, 1.2, 1.2, 'M')
  } else {
    p.line(19, 19, 22, 19, 'X')
    if (mouth !== 'flat') p.set(18, 18, 'X')
    if (mouth === 'grin') p.pts([[20, 20], [21, 20]], 'M')
  }
  drawEye(p, 13, 13, eye, 0.95)
  if (blush) p.pts([[16, 17], [17, 17]], 'D')
  if (tear) tearAt(p, 11, 17)
  return p.grid()
}
const roo: Species = {
  id: 'roo',
  name: 'Agile Wallaby',
  emoji: '🦘',
  blurb: 'Hops between data structures. Never skips leg day.',
  defaultName: 'Skip',
  palette: { G: '#c98a52', g: '#9a6436', H: '#e3ad78', S: '#7a4a26', B: '#f3dfbd', b: '#d8bb8c', N: '#2b1b12' },
  skinKeys: ['G', 'g', 'H', 'S', 'B', 'b'],
  anchors: { domeX: 9, domeTop: 9, eyeX: 13, eyeY: 13 },
  head: (o) => outline(rooHeadRaw(o)),
  body: (o, f) => {
    const p = new Px(58, 36)
    for (let x = 0; x <= 19; x++) {
      const half = 0.8 + x * 0.13
      const cy = 32.5 - x * 0.1
      p.rect(x, Math.round(cy - half), x, Math.round(cy + half), 'G')
    }
    p.ellipse(27, 24, 9.2, 8.6, 'G')
    p.ellipse(22, 28, 7, 5.6, 'G')
    const lift = f % 2 ? 1 : 0
    p.rect(20, 32 - lift, 39, 33 - lift, 'G')
    p.rect(37, 31 - lift, 40, 32 - lift, 'G')
    p.ellipse(35, 23, 1.9, 3.3, 'G')
    shade(p, 0)
    p.ellipse(30, 26, 5.4, 6.2, 'B', isG)
    return assemble(p, rooHeadRaw(o), 27, 0)
  },
}

// ───────────────────────────────────────────── 🐦 kookaburra
function kookaHeadRaw({ eye = 'open', mouth = 'smile', blush, tear }: HeadOpts = {}) {
  const p = new Px(26, 19)
  p.ellipse(10, 10.5, 8.6, 7.6, 'B')
  p.ellipse(9.5, 6, 7.4, 4.4, 'G', (c) => c === 'B')
  shade(p, 0)
  for (const [x, y] of [[5, 4], [8, 3], [11, 4], [13, 6], [6, 6], [10, 6]]) p.set(x, y, 'S')
  p.rect(3, 9, 15, 10, 'S', (c) => c !== '.')
  const l = lifted(mouth)
  // beak: dark upper, pale lower
  p.poly([[15.5, 8 - l], [25.5, 10 - l], [15.5, 11.2]], 'Q')
  p.poly([[15.5, 11.5 + (l ? 1 : 0)], [24.5, 11.5 + l], [15.5, 14 + l]], 'e')
  if (l) p.poly([[16, 11], [23.5, 10.5], [23.5, 12 + l], [16, 12.5]], 'M')
  else if (mouth === 'grin' || mouth === 'o') p.pts([[17, 11], [18, 11]], 'M')
  drawEye(p, 11.5, 9.5, eye, 0.8)
  if (blush) p.pts([[13, 12], [14, 12]], 'D')
  if (tear) tearAt(p, 10, 12)
  return p.grid()
}
const kooka: Species = {
  id: 'kooka',
  name: 'Kookaburra',
  emoji: '🐦',
  blurb: 'Laughs at your bugs. Then helps you fix them.',
  defaultName: 'Kooky',
  palette: { G: '#8a5a35', g: '#5e3b20', H: '#b07a4c', S: '#3e2614', B: '#f3ecdc', b: '#d9cdb3' },
  skinKeys: ['G', 'g', 'H', 'S'],
  anchors: { domeX: 9, domeTop: 3, eyeX: 11, eyeY: 9 },
  head: (o) => outline(kookaHeadRaw(o)),
  body: (o) => {
    const p = new Px(44, 32)
    p.rect(0, 28, 43, 29, 'A')
    p.pts([[6, 30], [7, 30], [30, 30]], 'a')
    p.poly([[9, 18], [2, 26], [5, 27], [12, 21]], 'G')
    p.ellipse(17, 19, 9, 7.4, 'G')
    shade(p, 0)
    p.ellipse(20, 21, 6.4, 5.4, 'B', (c) => c !== '.')
    for (const [x, y] of [[11, 17], [13, 19], [10, 20], [12, 15]]) p.set(x, y, 'U')
    for (const [x, y] of [[4, 24], [6, 23], [8, 21]]) p.set(x, y, 'S')
    p.pts([[16, 27], [17, 27], [21, 27], [22, 27]], 'q')
    return assemble(p, kookaHeadRaw(o), 10, 1)
  },
}

// ───────────────────────────────────────────── 🦎 frill-necked lizard
function frillyHeadRaw({ eye = 'open', mouth = 'smile', blush, tear }: HeadOpts = {}) {
  const p = new Px(26, 22)
  p.ellipse(8.5, 11, 8.4, 10, 'S')
  const rim = p.a.map((r) => [...r])
  for (let y = 0; y < 22; y++)
    for (let x = 0; x < 26; x++)
      if (rim[y][x] === 'S' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (rim[y + dy]?.[x + dx] ?? '.') === '.')) p.set(x, y, 'R')
  for (const a of [-2.4, -1.6, -0.8, 0.8, 1.6, 2.4, Math.PI]) p.line(10, 11, 10 + Math.cos(a) * 9, 11 + Math.sin(a) * 9.5, 'f')
  p.ellipse(16, 11, 7, 4.6, 'G', (c) => c !== 'X')
  p.rect(20, 9, 23, 13, 'G')
  p.pts([[24, 10], [24, 11], [24, 12]], 'G')
  shade(p, 9)
  const l = lifted(mouth)
  if (l || mouth === 'o') {
    p.poly([[14, 12], [25, 9 - l], [25, 14 + l]], 'Y')
    p.poly([[15, 12], [24, 10.5 - l], [24, 13 + l]], 'M')
  } else {
    p.line(15, 13, 24, 12, 'X')
    if (mouth !== 'flat') p.set(14, 12, 'X')
  }
  p.ellipse(17, 14.5, 4.5, 1.2, 'B', isG)
  drawEye(p, 17, 9, eye, 0.8)
  if (blush) p.pts([[19, 12], [20, 12]], 'D')
  if (tear) tearAt(p, 16, 12)
  return p.grid()
}
const frilly: Species = {
  id: 'frilly',
  name: 'Frill-necked Lizard',
  emoji: '🦎',
  blurb: 'Flares up under pressure. Runs on two legs when the timer is low.',
  defaultName: 'Frilly',
  palette: { G: '#8c8a5e', g: '#646340', H: '#b3b080', S: '#ff8a3d', B: '#ddd3a2', b: '#c2b682' },
  skinKeys: ['G', 'g', 'H', 'B', 'b'],
  anchors: { domeX: 16, domeTop: 6, eyeX: 17, eyeY: 9 },
  head: (o) => outline(frillyHeadRaw(o)),
  body: (o, f) => {
    const p = new Px(50, 34)
    for (let x = 0; x <= 16; x++) {
      const half = 0.6 + x * 0.1
      const cy = 31 - x * 0.45
      p.rect(x, Math.round(cy - half), x, Math.round(cy + half), 'G')
    }
    p.ellipse(22, 20, 8.5, 4.4, 'G')
    const legs = f % 2 ? [[18, 33, 15], [26, 31, 29]] : [[19, 31, 22], [25, 33, 23]]
    for (const [x, y, fx] of legs) {
      p.line(x, 22, x - 1, y - 1, 'G')
      p.line(x + 1, 22, x, y - 1, 'G')
      p.rect(Math.min(fx, x - 1), y, Math.max(fx, x - 1) + 2, y, 'G')
    }
    p.line(28, 21, 31, 25, 'G')
    shade(p, 0)
    p.ellipse(23, 22, 6, 1.6, 'B', (c) => c !== '.')
    return assemble(p, frillyHeadRaw(o), 23, 2)
  },
}

// ───────────────────────────────────────────── 🐸 green tree frog
function frogHeadRaw({ eye = 'open', mouth = 'smile', blush, tear }: HeadOpts = {}) {
  const p = new Px(26, 18)
  p.ellipse(13, 12, 12.3, 6.2, 'G')
  p.ellipse(7.5, 6.5, 4.3, 4.2, 'G')
  p.ellipse(18.5, 6.5, 4.3, 4.2, 'G')
  shade(p, 0)
  for (const [x, y] of [[4, 11], [21, 10], [13, 8], [10, 10]]) p.set(x, y, 'S')
  p.ellipse(13, 16, 9.5, 2.2, 'B', (c) => c !== '.')
  const l = lifted(mouth)
  if (l) {
    p.ellipse(13, 14, 7.5, 1.6 + l * 0.8, 'M')
    p.ellipse(13, 15, 3, 1, 'm', (c) => c === 'M')
  } else if (mouth === 'o') {
    p.ellipse(13, 14, 1.6, 1.4, 'M')
  } else {
    p.line(6, 13, 20, 13, 'X')
    if (mouth !== 'flat') p.pts([[5, 12], [21, 12]], 'X')
    if (mouth === 'grin') p.line(9, 14, 17, 14, 'M')
  }
  drawEye(p, 7.5, 6.5, eye, 0.95, 1, 0.4)
  drawEye(p, 18.5, 6.5, eye, 0.95, -1, 0.4)
  if (blush) p.pts([[3, 12], [4, 12], [22, 12], [23, 12]], 'D')
  if (tear) tearAt(p, 6, 10)
  return p.grid()
}
const frog: Species = {
  id: 'frog',
  name: 'Green Tree Frog',
  emoji: '🐸',
  blurb: 'Leaps through loops. Sticks the landing every time.',
  defaultName: 'Ribbit',
  palette: { G: '#58c467', g: '#348a44', H: '#96e08e', S: '#3a9a4a', B: '#f2f0d2', b: '#d9d4a8' },
  skinKeys: ['G', 'g', 'H', 'S', 'B', 'b'],
  // hats balance on top of the two eye bumps (so they never cover the eyes)
  anchors: { domeX: 13, domeTop: 1, eyeX: 13, eyeY: 6 },
  head: (o) => outline(frogHeadRaw(o)),
  body: (o, f) => {
    const p = new Px(34, 26)
    p.ellipse(6, 21, 6, 4.2, 'G')
    p.ellipse(28, 21, 6, 4.2, 'G')
    p.ellipse(17, 19, 10, 5.5, 'G')
    shade(p, 0)
    const toes = f % 2 ? [[10, 24], [23, 24]] : [[11, 24], [22, 24]]
    for (const [x, y] of toes) p.pts([[x, y], [x + 1, y], [x + 2, y]], 'F')
    p.pts([[0, 24], [1, 24], [32, 24], [33, 24]], 'F')
    return assemble(p, frogHeadRaw(o), 4, 1)
  },
}

// ───────────────────────────────────────────── 🐟 barramundi
function barraHeadRaw({ eye = 'open', mouth = 'smile', blush, tear }: HeadOpts = {}) {
  const p = new Px(26, 18)
  for (const [x0, x1] of [[2, 4], [5, 7], [8, 10], [11, 12]]) p.poly([[x0, 5], [x0 + 1, 0.5], [x1 + 0.6, 5]], 'S')
  p.ellipse(11, 10.5, 14, 6.6, 'G')
  shade(p, -9)
  p.ellipse(11, 14.8, 12.5, 2.4, 'B', (c) => c !== '.' && c !== 'S')
  for (let y = 6; y <= 14; y++) p.set(15 + Math.round(Math.sin(((y - 6) / 8) * Math.PI) * 1.4), y, 'g')
  p.poly([[13, 13], [17, 12], [16.5, 15.5]], 'S')
  const l = lifted(mouth)
  if (l || mouth === 'o') p.poly([[21, 11.5], [25.5, 10 - l], [25.5, 13.5 + l]], 'M')
  else {
    p.line(21, 12, 25, 11, 'X')
    if (mouth !== 'flat') p.set(20, 11, 'X')
  }
  drawEye(p, 19, 8, eye, 0.9)
  if (blush) p.pts([[17, 11], [18, 11]], 'D')
  if (tear) tearAt(p, 18, 11)
  return p.grid()
}
const barra: Species = {
  id: 'barra',
  name: 'Barramundi',
  emoji: '🐟',
  blurb: 'Slippery problem solver. The Top End\'s favourite catch.',
  defaultName: 'Barry',
  palette: { G: '#8fa79a', g: '#647d70', H: '#c4d6cb', S: '#56685e', B: '#e6eee8', b: '#c8d4cc' },
  skinKeys: ['G', 'g', 'H', 'S', 'B', 'b'],
  anchors: { domeX: 16, domeTop: 4, eyeX: 19, eyeY: 8 },
  head: (o) => outline(barraHeadRaw(o)),
  body: (o, f) => {
    const p = new Px(46, 22)
    const flick = f % 2 ? 1 : 0
    p.poly([[9, 11], [0, 2 + flick], [3, 11], [0, 20 - flick]], 'S')
    p.ellipse(20, 12, 13, 6.6, 'G')
    shade(p, 6)
    p.ellipse(20, 16, 12, 2.4, 'B', (c) => c === 'G' || c === 'g')
    p.poly([[13, 6.5], [16, 3], [19, 6]], 'S')
    return assemble(p, barraHeadRaw(o), 20, 2)
  },
}

// ───────────────────────────────────────────── 🦀 mud crab
function crabHeadRaw({ eye = 'open', mouth = 'smile', blush, tear }: HeadOpts = {}) {
  const p = new Px(26, 20)
  // eye stalks topped with bulbs (so closed/happy eyes still sit on something)
  p.rect(8, 5, 9, 9, 'G')
  p.rect(16, 5, 17, 9, 'G')
  p.ellipse(8.6, 3.3, 2.9, 3.1, 'G')
  p.ellipse(16.6, 3.3, 2.9, 3.1, 'G')
  // arms up to the claws
  p.line(5, 12, 3, 9, 'G')
  p.line(6, 12, 4, 9, 'G')
  p.line(20, 12, 22, 9, 'G')
  p.line(19, 12, 21, 9, 'G')
  // carapace
  p.ellipse(13, 14, 9.8, 5, 'G')
  // claws: big pincers with an open notch
  for (const [cx, dir] of [[3, -1], [22, 1]] as const) {
    p.ellipse(cx, 6, 3.2, 3.4, 'G')
    p.poly([[cx + dir * 0.5, 1.5], [cx + dir * 3.6, 0.4], [cx + dir * 2.6, 4]], 'G')
  }
  shade(p, -4)
  for (const [cx, dir] of [[3, -1], [22, 1]] as const) {
    p.poly([[cx - dir * 0.2, 2.6], [cx + dir * 2.4, 3.4], [cx + dir * 0.6, 5.2]], '.')
    p.set(cx + dir * 3, 0, 'S')
    p.set(cx - dir * 2, 4, 'S')
  }
  for (const x of [6, 9, 12, 15, 18, 21]) p.set(x, 9, 'S')
  p.ellipse(13, 18, 7, 1.4, 'B', (c) => c !== '.')
  const l = lifted(mouth)
  if (l || mouth === 'o') p.ellipse(13, 15, 2.2, 1 + l * 0.5, 'M')
  else {
    p.line(11, 15, 15, 15, 'X')
    if (mouth !== 'flat') p.pts([[10, 14], [16, 14]], 'X')
  }
  drawEye(p, 8.5, 3.2, eye, 0.82, 1, 0.4)
  drawEye(p, 16.5, 3.2, eye, 0.82, -1, 0.4)
  if (blush) p.pts([[7, 14], [8, 14], [18, 14], [19, 14]], 'D')
  if (tear) tearAt(p, 7, 7)
  return p.grid()
}
const crab: Species = {
  id: 'crab',
  name: 'Mud Crab',
  emoji: '🦀',
  blurb: 'Sideways thinker. Never lets go of a problem.',
  defaultName: 'Snips',
  palette: { G: '#4f6e5a', g: '#344a3c', H: '#73957c', S: '#2a3b30', B: '#cdbb8b', b: '#a99a6c' },
  skinKeys: ['G', 'g', 'H', 'S', 'B', 'b'],
  anchors: { domeX: 13, domeTop: 9, eyeX: 13, eyeY: 3 },
  head: (o) => outline(crabHeadRaw(o)),
  body: (o, f) => {
    const p = new Px(32, 26)
    const k = f % 2
    for (const [x0, x1, y1] of [[6, 1, 21 + k], [7, 2, 24 - k], [9, 4, 25], [25, 30, 21 + k], [24, 29, 24 - k], [22, 27, 25]]) {
      p.line(x0, 17, x1, y1, 'G')
      p.line(x0 + (x1 > x0 ? 1 : -1), 17, x1 + (x1 > x0 ? 1 : -1), y1, 'G')
    }
    shade(p, -4)
    return assemble(p, crabHeadRaw(o), 3, 0)
  },
}

// ───────────────────────────────────────────── 🐍 carpet python
function pythonHeadRaw({ eye = 'open', mouth = 'smile', blush, tear }: HeadOpts = {}) {
  const p = new Px(26, 18)
  // neck rising from the bottom-left
  for (const [x, y, r] of [[7, 17.2, 3.2], [8, 15, 3.2], [9.5, 12.8, 3.1], [11.5, 10.8, 3]] as const) p.ellipse(x, y, r, r * 0.95, 'G')
  // head: rounded, wider at the back, snout to the right
  p.ellipse(16.5, 7.4, 6.8, 4.5, 'G')
  p.ellipse(21.5, 8, 3, 3, 'G')
  shade(p, 0)
  // belly scales up the front of the neck
  for (const [x, y] of [[10, 17], [11, 15], [12, 14], [13, 12], [14, 11]]) p.set(x, y, 'B')
  // carpet-python blotches
  for (const [x, y] of [[6, 16], [7, 13], [9, 11], [13, 4], [16, 3], [11, 7]]) {
    p.set(x, y, 'S')
    p.set(x + 1, y, 'S')
  }
  const l = lifted(mouth)
  if (l || mouth === 'o') p.poly([[17, 9.5], [24.8, 8.2 - l], [24.8, 11.2 + l]], 'M')
  else p.line(17, 10, 24, 9.5, 'X')
  if (mouth === 'smile' || mouth === 'grin' || mouth === 'chomp') p.pts([[24, 10], [25, 10], [25, 9], [25, 11]], 'R')
  drawEye(p, 18, 6.3, eye, 0.82)
  if (blush) p.pts([[20, 9], [21, 9]], 'D')
  if (tear) tearAt(p, 17, 9)
  return p.grid()
}
const python: Species = {
  id: 'python',
  name: 'Carpet Python',
  emoji: '🐍',
  blurb: 'Literally speaks Python. Squeezes every last test.',
  defaultName: 'Pip',
  palette: { G: '#b89b5c', g: '#8a7243', H: '#d8be82', S: '#5b4425', B: '#ece0b9', b: '#d2c08f' },
  skinKeys: ['G', 'g', 'H', 'S', 'B', 'b'],
  anchors: { domeX: 16, domeTop: 3, eyeX: 18, eyeY: 6 },
  head: (o) => outline(pythonHeadRaw(o)),
  body: (o, f) => {
    const p = new Px(52, 30)
    const ph = f % 2 ? 0.6 : 0
    // slithering S-curve: a chain of discs tapering to the tail
    for (let i = 0; i <= 60; i++) {
      const t = i / 60
      const x = 2 + t * 30
      const y = 25 + Math.sin(t * Math.PI * 2 + ph) * 3
      const r = 0.9 + t * 2.4
      p.ellipse(x, y, r, r, 'G')
    }
    // rise up to the head
    for (const [x, y] of [[33, 23], [34.5, 20.5], [35.5, 18], [36, 15.5]] as const) p.ellipse(x, y, 3.2, 3.2, 'G')
    shade(p, 0)
    for (let i = 0; i < 9; i++) {
      const t = 0.12 + i * 0.1
      const x = Math.round(2 + t * 30), y = Math.round(25 + Math.sin(t * Math.PI * 2 + ph) * 3 - 1)
      p.set(x, y, 'S')
      p.set(x + 1, y, 'S')
    }
    return assemble(p, pythonHeadRaw(o), 25, 0)
  },
}

// ───────────────────────────────────────────── 🦜 sulphur-crested cockatoo
function cockyHeadRaw({ eye = 'open', mouth = 'smile', blush, tear }: HeadOpts = {}) {
  const p = new Px(26, 23)
  for (const f of [[[4, 10], [1, 1], [8, 8]], [[7, 9], [5, 0], [11, 8]], [[10, 9], [10, 2], [13, 9]]] as [number, number][][]) p.poly(f, 'S')
  p.ellipse(11, 15, 8.2, 7.2, 'G')
  shade(p, 0)
  const l = lifted(mouth)
  p.poly([[17, 12 - l], [21.5, 12.5 - l], [23, 15 - l], [22, 18 - l], [20.5, 16.5 - l], [17, 15.5 - l]], 'Q')
  p.poly([[17, 16 + l], [20.5, 16.5 + l], [19.5, 19 + l], [17, 18.5 + l]], 'q')
  if (l) p.poly([[17, 15.5 - l], [20.5, 16.5 - l], [20.5, 16.5 + l], [17, 16 + l]], 'M')
  drawEye(p, 13, 12.5, eye, 0.8)
  if (blush) p.pts([[14, 16], [15, 16]], 'D')
  else p.pts([[14, 16], [15, 16]], 'Y')
  if (tear) tearAt(p, 12, 15)
  return p.grid()
}
const cocky: Species = {
  id: 'cocky',
  name: 'Cockatoo',
  emoji: '🦜',
  blurb: 'Loudest in the group chat. Will absolutely roast your code.',
  defaultName: 'Cheeky',
  palette: { G: '#f4f3ec', g: '#cdcdc4', H: '#ffffff', S: '#ffd54a', B: '#e8e7df', b: '#d0cfc6' },
  skinKeys: ['G', 'g', 'H', 'B', 'b'],
  anchors: { domeX: 11, domeTop: 8, eyeX: 13, eyeY: 12 },
  head: (o) => outline(cockyHeadRaw(o)),
  body: (o, f) => {
    const p = new Px(40, 36)
    p.rect(0, 32, 39, 33, 'A')
    p.pts([[5, 34], [29, 34]], 'a')
    p.poly([[13, 22], [6, 33], [10, 33], [17, 25]], 'G')
    p.ellipse(19, 23, 8, 8.6, 'G')
    shade(p, 0)
    p.ellipse(16, 22, 4, 6.5, 'g', (c) => c !== '.')
    p.ellipse(21, 25, 4.8, 5, 'B', (c) => c !== '.' && c !== 'g')
    const t = f % 2
    p.pts([[18, 31], [19, 31 - t], [22, 31], [23, 31 - t]], 'q')
    return assemble(p, cockyHeadRaw(o), 9, 0)
  },
}

export const SPECIES: Record<string, Species> = { croc, roo, kooka, frilly, frog, barra, crab, python, cocky }
export const SPECIES_LIST: Species[] = Object.values(SPECIES)
export const speciesById = (id?: string | null): Species => SPECIES[id ?? 'croc'] ?? croc
/** "a kookaburra", "an agile wallaby" */
export const withArticle = (name: string) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`
