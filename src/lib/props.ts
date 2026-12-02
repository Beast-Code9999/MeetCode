// SPEC §28 Scenery props for the quest journey. Small hand-drawn pixel sprites; each world recolours them
// (a = main, b = shade, e = light, c = trunk/stone, d = accent, g = glow), so 20 drawings dress 18 worlds.
import { outline, type Grid, type Palette } from './pixel'

const RAW: Record<string, string[]> = {
  tree: [
    '...aaaa...',
    '..aeeaaa..',
    '.aeaaaaab.',
    'aaaaaaaabb',
    'aaaaaaabbb',
    '.aaaaabbb.',
    '..abbbbb..',
    '....cc....',
    '....cc....',
    '...cccc...',
  ],
  palm: [
    '.aa....aa...',
    'abba..abba..',
    '...aaaa..b..',
    '..a.cca.a...',
    '.a...c...a..',
    '.....cc.....',
    '......c.....',
    '......cc....',
    '.......c....',
    '......cc....',
    '.....ccc....',
  ],
  gum: [
    '..aa.aaa..',
    '.aeaaaaab.',
    'aaaa.abbb.',
    '.ab.e.bb..',
    '....ee....',
    '...e.e....',
    '....ee....',
    '....ec....',
    '....ee....',
    '....ec....',
    '...eeee...',
  ],
  bush: [
    '..aa.aa..',
    '.aeaaaaa.',
    'aaaaaaaab',
    'aaaaaabbb',
    '.bbbbbbb.',
  ],
  rock: [
    '..cccc..',
    '.ceeccc.',
    'ccccccbc',
    'cccccbbc',
    '.bbbbbb.',
  ],
  reeds: [
    'd..d..d',
    'd..d.da',
    'a.da.a.',
    'a.a..a.',
    '.aa.a.a',
    '.a..a.a',
    '.a.aa.a',
    '.aa.aa.',
    'bbbbbbb',
  ],
  crystal: [
    '..e...',
    '.ed...',
    '.dd.e.',
    'eddded',
    'dddddd',
    'ddbddb',
    '.dbdb.',
    'cccccc',
  ],
  mound: [
    '..cc..',
    '.ccec.',
    '.cecc.',
    '.cccb.',
    'ccecbc',
    'ccccbc',
    'cecccb',
    'ccccbb',
    'cccccbb',
  ],
  pillar: [
    'cccccc',
    '.eccb.',
    '.ecc..',
    '.eccb.',
    '..ccb.',
    '.ecb..',
    '.eccb.',
    '.eccb.',
    'cccccc',
    'bbbbbb',
  ],
  lantern: [
    '.cc.',
    'cggc',
    'cgdc',
    'cggc',
    '.cc.',
    '..c.',
    '..c.',
    '.ccc',
  ],
  boat: [
    '.....c......',
    '.....cd.....',
    '.....cdd....',
    '.....cddd...',
    'eeeeeeeeeeee',
    '.cccccccccb.',
    '..bbbbbbbb..',
  ],
  flower: [
    '.d.',
    'ded',
    '.d.',
    '.a.',
    'aa.',
  ],
  mushroom: [
    '.ddddd.',
    'deddedd',
    'ddddddd',
    '..eee..',
    '..eee..',
    '..eeb..',
  ],
  sign: [
    'cccccc.',
    'ceeeecc',
    'cccccc.',
    '..c....',
    '..c....',
    '..c....',
    '.ccc...',
  ],
  cloud: [
    '...eeee.....',
    '.eeeeeeeee..',
    'eeeeeeeeeeee',
    '.bbbbbbbbb..',
  ],
  coral: [
    'd.d..d',
    'dd.ddd',
    '.ddd.d',
    '..dddd',
    '..dd..',
    '.cccc.',
  ],
  totem: [
    '.cccc.',
    'cgccgc',
    'cccccc',
    '.cddc.',
    'cccccc',
    'cdccdc',
    '.cccc.',
    'cccccc',
    'cbbbbc',
  ],
  island: [
    '....aaaa....',
    '..aaeeaaaa..',
    '.aaaaaaaaab.',
    'dddddddddddd',
    '.dddddddddd.',
  ],
}

const cache = new Map<string, Grid>()
export function propGrid(name: string): Grid {
  const hit = cache.get(name)
  if (hit) return hit
  const g = outline(RAW[name] ?? RAW.rock, 'o', false)
  cache.set(name, g)
  return g
}

export const PROP_NAMES = Object.keys(RAW)

export interface PropColours {
  a: string
  b: string
  e: string
  c: string
  d: string
  g?: string
}
export const propPalette = (p: PropColours): Palette => ({ ...p, g: p.g ?? '#fff3a8', o: '#0b0f0c' })
