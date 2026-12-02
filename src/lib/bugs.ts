// SPEC §28 The enemies are Bugs: glitchy gremlins that live in bad code (never animals; the players are the
// animals). Hand-drawn body plans + per-level seeded variation (spots, antennae, palette per world), so every
// level has its own face. Bosses are big, horned and crowned. Pure data: rendered by the same pixel engine.
import { outline, rng, type Grid, type Palette } from './pixel'

const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

// B body · S shade · H highlight · E eye · P pupil · M mouth · T tooth · G glow · C crown · J jewel · R horn
// Each plan has two frames (feet / drips / tentacles move).
const MINIONS: [string[], string[]][] = [
  [[ // glitch blob
    '....HHHH....',
    '..HHBBBBBB..',
    '.HBBBBBBBBS.',
    '.BBEEBBEEBS.',
    '.BBEPBBEPBS.',
    '.BBBBBBBBBS.',
    '.BBMTMTMMBS.',
    '..SBBBBBBS..',
    '.S.S.SS.S.S.',
  ], [
    '....HHHH....',
    '..HHBBBBBB..',
    '.HBBBBBBBBS.',
    '.BBEEBBEEBS.',
    '.BBEPBBEPBS.',
    '.BBBBBBBBBS.',
    '.BBMMTMTMBS.',
    '..SBBBBBBS..',
    'S.S.S..S.S.S',
  ]],
  [[ // invader
    '..G......G..',
    '...B....B...',
    '..BBBBBBBB..',
    '.BBEEBBEEBB.',
    'BBBEPBBEPBBB',
    'B.BBBBBBBB.B',
    'B.BMTTTTMB.B',
    '...SS..SS...',
  ], [
    '.G........G.',
    '...B....B...',
    '..BBBBBBBB..',
    '.BBEEBBEEBB.',
    'BBBEPBBEPBBB',
    '..BBBBBBBB..',
    '.BBMTTTTMBB.',
    '..SS....SS..',
  ]],
  [[ // spiky ball
    '.....GG.....',
    '..S.BBBB.S..',
    '...BHHBBB...',
    '.SBEEBBEEBS.',
    '..BEPBBEPB..',
    'SBBBBBBBBBBS',
    '..BBMTTMBB..',
    '...BBBBBS...',
    '..S.BSSB.S..',
    '.....SS.....',
  ], [
    '....G..G....',
    '.S..BBBB..S.',
    '...BHHBBB...',
    'S.BEEBBEEB.S',
    '..BEPBBEPB..',
    '.SBBBBBBBBS.',
    '..BBMTTMBB..',
    '...BBBBBS...',
    '.S..BSSB..S.',
    '....S..S....',
  ]],
  [[ // wisp
    '...HHHHHH...',
    '..HBBBBBBB..',
    '.HBBBBBBBBS.',
    '.BBEEBBEEBS.',
    '.BBPEBBPEBS.',
    '.BBBBBBBBBS.',
    '.BBBMTTMBBS.',
    '.BBBBBBBBBS.',
    '.BS.BBS.BBS.',
    '.S...S...S..',
  ], [
    '...HHHHHH...',
    '..HBBBBBBB..',
    '.HBBBBBBBBS.',
    '.BBEEBBEEBS.',
    '.BBPEBBPEBS.',
    '.BBBBBBBBBS.',
    '.BBBMTTMBBS.',
    '.BBBBBBBBBS.',
    '.BBS.BBS.BS.',
    '..S...S...S.',
  ]],
]

const BOSSES: [string[], string[]][] = [
  [[ // horned king
    '.......C.CC.C.......',
    '.......CCCCCC.......',
    '.......CJCCJC.......',
    '.R...BBBBBBBBBB...R.',
    '.RR.BBBHHBBBBBBB.RR.',
    '..RRBHHBBBBBBBBBRR..',
    '...BHBBBBBBBBBBBB...',
    '..BBMMMBBBBBBMMMBB..',
    '..BBEEEBBBBBBEEEBB..',
    '..BBEPEBBBBBBEPEBB..',
    '..BBBBBBBBBBBBBBBS..',
    '..BBMTMTMTMTMTMMBS..',
    '..BBMMMMMMMMMMMMBS..',
    '...BBBBBBBBBBBBBS...',
    '..SSBBBBBBBBBBBBSS..',
    '.SS.SS..SSSS..SS.SS.',
  ], [
    '.......C.CC.C.......',
    '.......CCCCCC.......',
    '.......CJCCJC.......',
    '.R...BBBBBBBBBB...R.',
    '.RR.BBBHHBBBBBBB.RR.',
    '..RRBHHBBBBBBBBBRR..',
    '...BHBBBBBBBBBBBB...',
    '..BBMMMBBBBBBMMMBB..',
    '..BBEEEBBBBBBEEEBB..',
    '..BBEPEBBBBBBEPEBB..',
    '..BBBBBBBBBBBBBBBS..',
    '..BBMMTMTMTMTMTMBS..',
    '..BBMMMMMMMMMMMMBS..',
    '...BBBBBBBBBBBBBS...',
    '.SSSBBBBBBBBBBBBSSS.',
    'SS..SS.SS..SS.SS..SS',
  ]],
  [[ // tentacle core
    '........CCCC........',
    '.......CJCCJC.......',
    '......HHBBBBBB......',
    '....HHBBBBBBBBBB....',
    '...HBBBBBBBBBBBBS...',
    '..HBBMMMBBBBMMMBBS..',
    '..BBBEEEEBBEEEEBBS..',
    '..BBBEPPEBBEPPEBBS..',
    '..BBBBBBBBBBBBBBBS..',
    '...BBMTMTMTMTMTBS...',
    '...BBBMMMMMMMMBBS...',
    '....SBBBBBBBBBBS....',
    '..SS.SBS.SS.SBS.SS..',
    '.S...S..S..S..S...S.',
    'S...S...S..S...S...S',
  ], [
    '........CCCC........',
    '.......CJCCJC.......',
    '......HHBBBBBB......',
    '....HHBBBBBBBBBB....',
    '...HBBBBBBBBBBBBS...',
    '..HBBMMMBBBBMMMBBS..',
    '..BBBEEEEBBEEEEBBS..',
    '..BBBEPPEBBEPPEBBS..',
    '..BBBBBBBBBBBBBBBS..',
    '...BBMMTMTMTMTMBS...',
    '...BBBMMMMMMMMBBS...',
    '....SBBBBBBBBBBS....',
    '...SS.SBS..SBS.SS...',
    '..S..S..S..S..S..S..',
    '.S..S...S..S...S..S.',
  ]],
]

const cache = new Map<string, [Grid, Grid]>()

/** Two frames for a level's Bug (or boss). Seeded by the problem id, so it never changes. */
export function bugGrids(id: string, boss = false): [Grid, Grid] {
  const key = `${id}|${boss}`
  const hit = cache.get(key)
  if (hit) return hit
  const r = rng(hash(id) || 1)
  const plans = boss ? BOSSES : MINIONS
  const [a, b] = plans[hash(id + ':plan') % plans.length]
  // per-level variation: mirrored spots on the body
  const spots: [number, number][] = []
  for (let i = 0; i < (boss ? 3 : 2); i++) spots.push([Math.floor(r() * a[0].length / 2), Math.floor(r() * a.length)])
  const vary = (g: string[]) =>
    g.map((row, y) =>
      [...row].map((ch, x) => {
        const mx = Math.min(x, row.length - 1 - x)
        return ch === 'B' && spots.some(([sx, sy]) => sx === mx && sy === y) ? 'H' : ch
      }).join(''),
    )
  const out: [Grid, Grid] = [outline(vary(a), 'o', true), outline(vary(b), 'o', true)]
  cache.set(key, out)
  return out
}

/** Each world's Bugs share a colour scheme (glitchy neon, never animal-coloured). */
const SCHEMES: Record<string, [string, string, string]> = {
  'hash-harbour': ['#ff5d8f', '#c2306a', '#ffa6c4'],
  'twin-rivers': ['#4fd1ff', '#1e88c7', '#a8ecff'],
  'stack-swamp': ['#b46bff', '#7a35d6', '#dcb4ff'],
  'window-wetlands': ['#ff8f3d', '#d0591a', '#ffc596'],
  'binary-billabong': ['#3dffb0', '#16b97a', '#a6ffd9'],
  'linked-lagoon': ['#ff4d4d', '#b8232b', '#ffa3a3'],
  'tree-temple': ['#c6ff3d', '#7eb81a', '#e6ff9e'],
  'trie-treetops': ['#ffd83d', '#c79a12', '#fff0a6'],
  'heap-mounds': ['#ff6bd6', '#b8309a', '#ffb3ec'],
  'backtrack-bush': ['#6b8cff', '#3a55d6', '#b4c5ff'],
  'graph-jungle': ['#3dfff1', '#16b0a6', '#a6fff9'],
  'pathfinder-plateau': ['#ff3d6e', '#b81a45', '#ffa6bd'],
  'dp-volcano': ['#ff6a1a', '#c23d06', '#ffb48a'],
  'grid-gorge': ['#a45bff', '#6a2bd6', '#d4b0ff'],
  'greedy-gorge': ['#9dff3d', '#5cb81a', '#d0ffa6'],
  'interval-islands': ['#3dbbff', '#1a73c2', '#a6dcff'],
  'mangrove-maths': ['#ff3dd8', '#b01a9a', '#ffa6ef'],
  'bitwise-bay': ['#3dff6e', '#16b843', '#a6ffbd'],
}

export function bugPalette(world: string, boss = false): Palette {
  const [b, s, hi] = SCHEMES[world] ?? SCHEMES['hash-harbour']
  return { B: b, S: s, H: hi, o: '#12081f', E: boss ? '#fff35a' : '#ffffff', P: '#12081f', M: '#12081f', T: '#ffffff', G: hi, C: '#ffd23f', J: '#ff4d6d', R: '#f4efe0' }
}

const MINION_NAMES = [
  'Off-by-One Imp', 'Null Pointer Wisp', 'Syntax Slime', 'Infinite Looper', 'Heisenbug', 'Edge Case Gremlin', 'Typo Sprite',
  'Race Condition', 'Memory Leak', 'Segfault Spark', 'Dangling Pointer', 'Stack Smasher', 'Timeout Troll', 'Undefined Phantom',
  'NaN Gremlin', 'Out-of-Bounds Imp', 'Silent Failure', 'Flaky Test', 'Spaghetti Blob', 'Merge Conflict', 'Copy-Paste Clone',
  'Integer Overflow', 'Rounding Error', 'Deadlock Duo', 'Magic Number', 'Tab-vs-Space', 'Missing Semicolon', 'Hardcoded Hex',
]

export function bugName(id: string): string {
  return MINION_NAMES[hash(id + ':name') % MINION_NAMES.length]
}
