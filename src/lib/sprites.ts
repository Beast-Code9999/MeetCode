// MeetCode pixel art: skins, hats (evolution + cosmetics), eggs and UI icons.
// Chomp himself is drawn procedurally in croc.ts; croc grids use semantic characters
// (G body, g shade, H highlight, S scutes, B belly, …) so skins are just palettes.
import { compose, outline, type Grid, type Palette } from './pixel.ts'
import type { HeadOpts } from './draw.ts'
import { speciesById, type Anchors } from './critters.ts'
export type { Eye, HeadOpts, Mouth } from './draw.ts'

// ─────────────────────────────────────────────────────────── shared colours
export const INK = '#0b1a0f'

const COMMON: Palette = {
  o: INK,
  W: '#ffffff',
  P: '#141821',
  X: '#13240f',
  T: '#ffffff',
  M: '#d2405f',
  m: '#8c1f3a',
  N: '#16300f',
  I: '#7fd8ff',
  // accessory colours (fixed across skins)
  K: '#ffd23f', k: '#d39a14', R: '#ef4b3f', r: '#a92b25', U: '#4c8dff', u: '#2c55b8',
  V: '#9b6bff', v: '#6340c4', Z: '#a8b1ba', z: '#5d6670', w: '#f8f6ee', A: '#b07a3e', a: '#73491f',
  E: '#f6eedb', e: '#d6c59b', C: '#3fe0f0', c: '#1f98a6', F: '#ffa12b', f: '#ff5a1f',
  Y: '#ffec5c', y: '#d8b630', L: '#4cc96a', l: '#2b8a45', D: '#ff73b3', d: '#c7407f',
  Q: '#23262f', q: '#3a404d', J: '#ffffff', i: '#3fa7d6',
}

export interface Skin {
  id: string
  name: string
  free: boolean
  colors: { G: string; g: string; H: string; S: string; B: string; b: string; P?: string }
}

export const SKINS: Skin[] = [
  { id: 'classic', name: 'Natural', free: true, colors: { G: '#5cbf4a', g: '#3a8a2f', H: '#9ae06a', S: '#2c6b25', B: '#ece6a8', b: '#c8c07c' } },
  { id: 'saltie', name: 'Olive', free: true, colors: { G: '#8f9d4c', g: '#66722f', H: '#b9c672', S: '#4c5524', B: '#f0e7bb', b: '#cfc48e' } },
  { id: 'ocean', name: 'Harbour Blue', free: true, colors: { G: '#41a6ff', g: '#2470c8', H: '#93d3ff', S: '#1b559c', B: '#d9f1ff', b: '#a9d3ee' } },
  { id: 'hibiscus', name: 'Hibiscus Pink', free: true, colors: { G: '#ff70a6', g: '#d4467e', H: '#ffa7cb', S: '#a8305c', B: '#ffe3ef', b: '#f2b8cf' } },
  { id: 'albino', name: 'Albino', free: false, colors: { G: '#f4f0e8', g: '#d3cab9', H: '#ffffff', S: '#beb3a0', B: '#ffdede', b: '#efbcbc', P: '#e0405c' } },
  { id: 'golden', name: 'Golden', free: false, colors: { G: '#f4c843', g: '#c9962a', H: '#ffe68c', S: '#a2761a', B: '#fff3c6', b: '#ecd793' } },
  { id: 'midnight', name: 'Midnight', free: false, colors: { G: '#5446a6', g: '#352a7a', H: '#8172d9', S: '#241c58', B: '#b3aaef', b: '#8b81d1' } },
  { id: 'neon', name: 'Neon Mindil', free: false, colors: { G: '#21e6c6', g: '#12a892', H: '#93fff1', S: '#0b7564', B: '#ff7ad8', b: '#d950b4' } },
  { id: 'sunset', name: 'Darwin Sunset', free: false, colors: { G: '#ff8a3d', g: '#d65f26', H: '#ffbc80', S: '#a6451a', B: '#ffe2a6', b: '#f2c27a' } },
]

export const skinById = (id?: string | null) => SKINS.find((s) => s.id === id) ?? SKINS[0]

export function crocPalette(skin: string | Skin = 'classic'): Palette {
  return critterPalette('croc', typeof skin === 'string' ? skin : skin.id)
}

/** A species' natural colours, recoloured by a skin (only the keys that species allows). */
export function critterPalette(species: string | null | undefined, skin: string | null | undefined = 'classic'): Palette {
  const sp = speciesById(species)
  const base: Palette = { ...COMMON, ...sp.palette }
  if (!skin || skin === 'classic') return base
  const s = skinById(skin)
  const colors = s.colors as Record<string, string | undefined>
  for (const k of sp.skinKeys) if (colors[k]) base[k] = colors[k]!
  if (colors.P) base.P = colors.P
  return base
}

// ─────────────────────────────────────────────────────────── hats
// Hats anchor to the head: 'top' = sits on the eye dome, 'eye' = worn over the eye.
// `sink` = how many hat rows overlap the head; `dx` nudges horizontally.
export interface Hat {
  id: string
  name: string
  grid: Grid
  anchor: 'top' | 'eye'
  sink: number
  dx: number
}

const hat = (id: string, name: string, rows: Grid, anchor: 'top' | 'eye' = 'top', sink = 2, dx = 0): Hat => ({
  id, name, grid: outline(rows), anchor, sink, dx,
})

export const HATS: Record<string, Hat> = {
  // ── evolution hats (one per tier)
  eggshell: hat('eggshell', 'Egg Shell', ['...EEEEE...', '..EEeEEEE..', '.EEEEEEeEE.', 'EEeEEEEEEEE', 'E.E.E.E.E.E'], 'top', 3),
  beanie: hat('beanie', 'Propeller Beanie', ['..RRR.UUU..', '.....Y.....', '....RYU....', '..RRRRUUU..', '.RRRRRUUUU.', 'RRRRRRUUUUU', 'YYYYYYYYYYY'], 'top', 3),
  headphones: hat('headphones', 'Headphones', ['....QQQQQQQ....', '..QQ.......QQ..', '.Q...........Q.', 'Q.............Q', 'Q.............Q', 'DD...........DD', 'DD...........DD', 'DD...........DD', 'dd...........dd'], 'top', 7),
  akubra: hat('akubra', 'Akubra', ['....AAAAA....', '...AAAAAAA...', '...AAAAAAA...', '...aaaaaaa...', 'AAAAAAAAAAAAA', '.aaaaaaaaaaa.'], 'top', 3),
  wizard: hat('wizard', 'Wizard Hat', ['.......VY..', '......VVV..', '.....VVVV..', '....VVYVV..', '....VVVVVV.', '...VVVVVVV.', '...VVVYVVVV', '..VVVVVVVVV', 'vvvvvvvvvvvvv'], 'top', 2, 1),
  visor: hat('visor', 'Cyber Visor', ['CCCCCCCCCCCC', 'CwwCCCCCCCCC', 'CCCCCCCCCCCC', 'cccccccccccc'], 'eye', 0, 1),
  crown: hat('crown', 'Golden Crown', ['K...K...K...K', 'KK.KKK.KKK.KK', 'KKKKKKKKKKKKK', 'KRKKKUKKKRKKK', 'kkkkkkkkkkkkk'], 'top', 2),
  // ── cosmetic hats
  party: hat('party', 'Party Hat', ['....Y....', '...DDD...', '...YYY...', '..DDDDD..', '..YYYYY..', '.DDDDDDD.', 'YYYYYYYYY'], 'top', 2),
  santa: hat('santa', 'Santa Hat', ['.........ww', '......RRRww', '....RRRRR..', '...RRRRRR..', '..RRRRRRR..', 'wwwwwwwwwww', 'wwwwwwwwwww'], 'top', 3),
  chef: hat('chef', 'Chef Hat', ['.ww..ww..', 'wwwwwwwww', 'wwwwwwwww', 'wwwwwwwww', '.wwwwwww.', '.wwwwwww.', '.zzzzzzz.'], 'top', 2),
  flower: hat('flower', 'Hibiscus', ['.DDD.', 'DDYDD', 'DYYYD', 'DDYDD', '.DDD.'], 'top', 2, -3),
  pirate: hat('pirate', 'Pirate Bandana', ['...RRRRRR...', '..RRwRRRwRR.', '.RRRRRRRRRRR', 'RRRRRRRRRRRR', 'R...........', 'RR..........'], 'top', 3),
  halo: hat('halo', 'Halo', ['.YYYYYYYYY.', 'Y.........Y', '.YYYYYYYYY.'], 'top', -2),
  horns: hat('horns', 'Devil Horns', ['R.........R', 'RR.......RR', '.RR.....RR.'], 'top', 1),
  gradcap: hat('gradcap', 'Grad Cap', ['.....Q.....', '..QQQQQQQ..', 'QQQQQQQQQQQ', '...QQQQQ..K', '...QQQQQ..K', '...qqqqq..K'], 'top', 2),
  bucket: hat('bucket', 'Bucket Hat', ['...LLLLL...', '..LLLLLLL..', '..LLLLLLL..', '..lllllll..', 'LLLLLLLLLLL'], 'top', 3),
  sunnies: hat('sunnies', 'Sunnies', ['QQQQQQQQQQQ', 'QqwQQQQqwQQ', 'QQQQ...QQQ.', '.QQ.....Q..'], 'eye', 0, 1),
}

/** Evolution: the hat each tier wears (index = tier rank 0..6). */
export const TIER_HATS = ['eggshell', 'beanie', 'headphones', 'akubra', 'wizard', 'visor', 'crown'] as const
export const HAT_COSMETICS = ['party', 'santa', 'chef', 'flower', 'pirate', 'halo', 'horns', 'gradcap', 'bucket', 'sunnies'] as const

/** Where to draw a hat for an outlined head drawn at (hx, hy), using that species' anchors. */
export function hatPos(h: Hat, hx: number, hy: number, a: Anchors): { x: number; y: number } {
  const w = h.grid[0].length
  if (h.anchor === 'eye') return { x: Math.round(hx + a.eyeX + 1 - Math.floor(w / 2) + h.dx), y: Math.round(hy + a.eyeY + 1 - Math.floor(h.grid.length / 2)) }
  return { x: Math.round(hx + a.domeX + 1 - Math.floor(w / 2) + h.dx), y: Math.round(hy + a.domeTop + 1 + h.sink - h.grid.length + 1) }
}

// ─────────────────────────────────────────────────────────── composed critters
export const AVATAR_W = 28
export const AVATAR_H = 31

/** Head + hat on a fixed canvas (bottom-aligned, so tall ears/crests use the hat headroom). */
export function critterAvatar(species: string | null | undefined, opts: HeadOpts = {}, hatId?: string | null): Grid {
  const sp = speciesById(species)
  const head = sp.head(opts)
  const h = hatId ? HATS[hatId] : undefined
  const hx = Math.floor((AVATAR_W - head[0].length) / 2)
  const hy = AVATAR_H - head.length
  const layers = [{ grid: head, x: hx, y: hy }]
  if (h) layers.push({ grid: h.grid, ...hatPos(h, hx, hy, sp.anchors) })
  return compose(AVATAR_W, AVATAR_H, layers)
}
export const crocAvatar = (opts: HeadOpts = {}, hatId?: string | null) => critterAvatar('croc', opts, hatId)

/** Full body + optional hat. */
export function critterMascot(species: string | null | undefined, opts: HeadOpts = {}, hatId?: string | null, legFrame = 0): Grid {
  const sp = speciesById(species)
  const { grid, hx, hy } = sp.body(opts, legFrame)
  const h = hatId ? HATS[hatId] : undefined
  const top = 9
  const W = grid[0].length, H = grid.length + top
  const layers = [{ grid, x: 0, y: top }]
  if (h) layers.push({ grid: h.grid, ...hatPos(h, hx, hy + top, sp.anchors) })
  return compose(W, H, layers)
}
export const crocMascot = (opts: HeadOpts = {}, hatId?: string | null, legFrame = 0) => critterMascot('croc', opts, hatId, legFrame)

/** Eyes-and-snout peeking out of the water (scenes, loaders, Meet race lanes). */
export function critterPeek(species: string | null | undefined, eye: HeadOpts['eye'] = 'open'): Grid {
  const head = speciesById(species).head({ eye, mouth: 'flat' })
  return head.slice(0, Math.ceil(head.length * 0.58))
}
export const crocPeek = (eye: HeadOpts['eye'] = 'open') => critterPeek('croc', eye)

// ─────────────────────────────────────────────────────────── eggs (Hatchling + onboarding)
export const EGG: Grid = outline([
  '...EEEE...',
  '..EEEEEE..',
  '.EEEeEEEE.',
  '.EEEEEEeE.',
  'EEeEEEEEEE',
  'EEEEEEEEeE',
  'EEEEEeEEEE',
  'EeEEEEEEEE',
  '.EEEEEEEE.',
  '..eEEEEe..',
  '...eeee...',
])

export const EGG_CRACKED: Grid = outline([
  '...EEEE...',
  '..EEEXEE..',
  '.EEEXEEEE.',
  '.EEXXEEeE.',
  'EEeEXXEEEE',
  'EEEEEXEEeE',
  'EEEEEeEEEE',
  'EeEEEEEEEE',
  '.EEEEEEEE.',
  '..eEEEEe..',
  '...eeee...',
])

/** Baby croc peeking out of a broken egg — the Hatchling tier. */
export const HATCHLING: Grid = outline([
  '...HHH.......',
  '..HWWPH......',
  '..GWWPGGGGGN.',
  '.GGGGGGGGGGGG',
  '.GGGXTXXTXXG.',
  'E.EBBBBBBBE.E',
  'EEEEBBBBBEEEE',
  'EEeEEEEEEEeEE',
  'EEEEEEeEEEEEE',
  '.EEEEEEEEEEE.',
  '..eEEEEEEEe..',
  '....eeeee....',
])

// ─────────────────────────────────────────────────────────── icons (12×12-ish, outlined)
const icon = (g: Grid) => outline(g)

export const ICONS = {
  coin: icon(['..YYYY..', '.YKKKKY.', 'YKKyyKKY', 'YKKyKKKY', 'YKKyKKKY', 'YKKyyKKY', '.YKKKKY.', '..yyyy..']),
  gem: icon(['..CCCC..', '.CwCCCC.', 'CCCCCCCC', 'cCCCCCCc', '.cCCCCc.', '..cCCc..', '...cc...']),
  star: icon(['....Y....', '...YYY...', 'YYYYYYYYY', '.YYYwYYY.', '..YYYYY..', '.YYY.YYY.', '.YY...YY.']),
  fire: icon(['...F....', '..FF..F.', '.FFF.FF.', '.FFYFFF.', 'FFYYYFFf', 'fFYYYYFf', 'fFFYYFFf', '.ffFFff.']),
  ice: icon(['..III...', '.IwIII..', 'IIIIIIII', 'IwIIIIiI', 'IIIIIIiI', '.IIIiii.', '..iiii..']),
  trophy: icon(['KKKKKKKK', 'KwKKKKKK', 'KKKKKKKK', '.KKKKKK.', '..KKKK..', '...KK...', '..kkkk..', '.kkkkkk.']),
  sword: icon(['......Zw', '.....ZwZ', '....ZwZ.', '...ZwZ..', 'a.ZwZ...', '.aaZ....', '.aAa....', 'a..a....']),
  map: icon(['wwwwwwww', 'wLLwwUUw', 'wLLLwUUw', 'wwLLwwUw', 'wRwLLwww', 'wwwwLLww', 'eeeeeeee']),
  ticket: icon(['DDDDDDDDD', 'DwwDDDDDD', '.DDDDDDD.', '.DDDYDDD.', 'DDDDDDDDD', 'ddddddddd']),
  cart: icon(['Q.......', 'QQQQQQQQ', '.QYYYYYQ', '.QYYYYQ.', '.QQQQQQ.', '..q..q..']),
  chest: icon(['.aaaaaa.', 'aAAAAAAa', 'aKKKKKKa', 'aAAKKAAa', 'aAAKKAAa', 'aAAAAAAa', 'aaaaaaaa']),
  skull: icon(['.wwwww.', 'wwwwwww', 'wQQwQQw', 'wQQwQQw', 'wwwQwww', '.wwwww.', '.w.w.w.']),
  heart: icon(['.RR.RR.', 'RwRRRRR', 'RRRRRRR', '.RRRRR.', '..RRR..', '...R...']),
  chat: icon(['wwwwwwww', 'wQwQwQww', 'wwwwwwww', '.wwwwwww', '..ww....', '..w.....']),
  bell: icon(['...K...', '..KKK..', '.KKKKK.', '.KKKKK.', '.KKKKK.', 'KKKKKKK', '...k...']),
  crown: icon(['K..K..K', 'KK.K.KK', 'KKKKKKK', 'KRKUKRK', 'kkkkkkk']),
  egg: icon(['..EE..', '.EEEE.', 'EEeEEE', 'EEEEeE', 'EEEEEE', '.eEEe.']),
  bolt: icon(['....YY', '...YY.', '..YY..', '.YYYYY', '...YY.', '..YY..', '.YY...', 'YY....']),
  clock: icon(['.wwwww.', 'wwwQwww', 'wwwQwww', 'wwwQQww', 'wwwwwww', '.wwwww.']),
  lock: icon(['.ZZZZ.', 'Z....Z', 'Z....Z', 'KKKKKK', 'KKkkKK', 'KKkkKK', 'KKKKKK']),
  check: icon(['......L', '.....LL', 'L...LL.', 'LL.LL..', '.LLL...', '..L....']),
  cross: icon(['R....R', '.R..R.', '..RR..', '..RR..', '.R..R.', 'R....R']),
  megaphone: icon(['.....F', '...FFF', 'QQFFFF', 'QQFFFF', '...FFF', '..q..F', '..q...']),
  poke: icon(['...w....', '..ww....', '..ww....', '..wwwww.', 'wwwwwwww', 'wwwwwwww', '.wwwwww.']),
  puzzle: icon(['..UU....', 'UUUUUU..', 'UUUUUUUU', 'UUUUUUUU', '..UUUU..', 'UUUUUU..', 'uuuuuu..']),
  colosseum: icon(['.ZZZZZZ.', 'ZQZQZQZZ', 'ZZZZZZZZ', 'ZQZQZQZZ', 'ZZZZZZZZ', 'zzzzzzzz']),
  home: icon(['...RR...', '..RRRR..', '.RRRRRR.', 'RRRRRRRR', '.wwwwww.', '.wwAAww.', '.wwAAww.']),
  user: icon(['..LL..', '.LLLL.', '.LLLL.', '..LL..', 'LLLLLL', 'LLLLLL']),
  gift: icon(['.R..R.', 'RRRRRR', 'wwRRww', 'wwRRww', 'wwRRww', 'wwRRww']),
  sparkle: icon(['...Y...', '...Y...', '.YYwYY.', '...Y...', '...Y...']),
  zzz: icon(['wwww....', '..w.....', '.w......', 'wwww.www', '......w.', '.....www']),
  bug: icon(['.Q..Q.', '..QQ..', '.RRRR.', 'RQRRQR', 'RRQQRR', '.RRRR.']),
  rocket: icon(['...ww...', '..wwww..', '..wCCw..', '..wwww..', '.Rwwww.R', 'R.wwww.R', '...FF...', '...ff...']),
  hammer: icon(['ZZZZ....', 'ZZZZ....', '..aa....', '...aa...', '....aa..', '.....aa.']),
  book: icon(['UUUUUUw', 'UwwwwUw', 'UUUUUUw', 'UwwwwUw', 'UUUUUUw', 'uuuuuuu']),
  shield: icon(['ZZZZZZ', 'ZUUUUZ', 'ZUwUUZ', 'ZUUUUZ', '.ZUUZ.', '..ZZ..']),
  fog: icon(['..ZZZ...', '.ZZZZZ..', 'ZZZZZZZZ', '........', '.ZZZZZZ.', 'ZZZZZZZZ']),
  shuffle: icon(['UU....UU', '..U..U..', '...UU...', '...UU...', '..U..U..', 'UU....UU']),
  hint: icon(['..YYY..', '.YYwYY.', '.YYYYY.', '..YYY..', '..ZZZ..', '...z...']),
} satisfies Record<string, Grid>

export type IconName = keyof typeof ICONS
export const ICON_PALETTE: Palette = { ...COMMON }
