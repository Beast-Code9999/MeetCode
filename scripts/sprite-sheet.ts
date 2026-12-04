// Dev tool: renders every sprite to a PNG sheet so the pixel art can be reviewed.
//   node scripts/sprite-sheet.ts out.png            → Chomp, hats, skins, eggs, icons + the whole critter cast
//   node scripts/sprite-sheet.ts out.png roo,frog   → just those critters (every expression, hat and skin)
//   node scripts/sprite-sheet.ts out.png den        → den furniture, walls and floors (SPEC §33)
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { toRGBA, type Grid, type Palette } from '../src/lib/pixel.ts'
import { SPECIES_LIST } from '../src/lib/critters.ts'
import { DEN_ITEMS, DEN_PALETTE, denArt, FLOOR_IDS, surfaceGrid, WALL_IDS } from '../src/lib/den.ts'
import { critterAvatar, critterMascot, critterPalette, critterPeek, crocAvatar, crocMascot, crocPalette, crocPeek, EGG, EGG_CRACKED, HATCHLING, HATS, ICON_PALETTE, ICONS, SKINS, TIER_HATS } from '../src/lib/sprites.ts'

const SCALE = 6, GAP = 4, BG = [0x14, 0x24, 0x1a]
const c = crocPalette('classic')
const items: { g: Grid; p: Palette }[][] = [
  ([['open', 'smile'], ['blink', 'smile'], ['happy', 'grin'], ['happy', 'chomp'], ['sad', 'flat'], ['sleep', 'flat'], ['angry', 'open'], ['wide', 'o'], ['dead', 'flat']] as const).map(([eye, mouth]) => ({ g: crocAvatar({ eye, mouth }), p: c })),
  TIER_HATS.map((h) => ({ g: crocAvatar({}, h), p: c })),
  Object.keys(HATS).filter((h) => !(TIER_HATS as readonly string[]).includes(h)).map((h, i) => ({ g: crocAvatar({ eye: 'happy', mouth: 'grin' }, h), p: crocPalette(SKINS[i % SKINS.length]) })),
  SKINS.map((s) => ({ g: crocAvatar(), p: crocPalette(s) })),
  [{ g: crocMascot({ eye: 'happy', mouth: 'chomp' }, 'akubra'), p: c }, { g: crocPeek(), p: c }, { g: EGG, p: c }, { g: EGG_CRACKED, p: c }, { g: HATCHLING, p: c }],
  Object.values(ICONS).map((g) => ({ g, p: ICON_PALETTE })),
  // the cast: one row of bodies, one of avatars
  SPECIES_LIST.map((sp, i) => ({ g: critterMascot(sp.id, { eye: 'happy', mouth: 'grin' }, TIER_HATS[i % TIER_HATS.length]), p: critterPalette(sp.id) })),
  SPECIES_LIST.map((sp) => ({ g: critterAvatar(sp.id, {}), p: critterPalette(sp.id) })),
]

// focus mode: every expression / hat / skin for the named critters
const only = process.argv[3]?.split(',').filter(Boolean)
if (only?.[0] === 'den') {
  items.length = 0
  const row = (ids: typeof DEN_ITEMS) => ids.map((d) => ({ g: denArt(d.art), p: DEN_PALETTE }))
  items.push(row(DEN_ITEMS.slice(0, 12)), row(DEN_ITEMS.slice(12)))
  const surf = (kind: 'wall' | 'floor', id: string) => { const s = surfaceGrid(kind, id); return { g: s.grid.map((r) => r.slice(0, 60).replace(/\./g, '~')).slice(0, 30), p: { ...DEN_PALETTE, '~': s.base } } }
  items.push([...WALL_IDS.map((id) => surf('wall', id)), ...FLOOR_IDS.map((id) => surf('floor', id))])
} else if (only?.length) {
  items.length = 0
  for (const id of only) {
    const p = critterPalette(id)
    items.push(([['open', 'smile'], ['happy', 'grin'], ['happy', 'chomp'], ['sad', 'flat'], ['sleep', 'flat'], ['angry', 'open'], ['wide', 'o'], ['dead', 'flat']] as const).map(([eye, mouth]) => ({ g: critterAvatar(id, { eye, mouth, tear: eye === 'sad', blush: mouth === 'grin' }), p })))
    items.push(Object.keys(HATS).map((h) => ({ g: critterAvatar(id, {}, h), p })))
    items.push([{ g: critterMascot(id, { eye: 'happy', mouth: 'chomp' }, 'crown', 1), p }, { g: critterPeek(id), p }, ...SKINS.map((s) => ({ g: critterAvatar(id, { eye: 'happy', mouth: 'grin' }), p: critterPalette(id, s.id) }))])
  }
}

const rows = items.map((row) => row.map(({ g, p }) => toRGBA(g, p)))
const W = Math.max(...rows.map((r) => r.reduce((s, i) => s + i.w * SCALE + GAP * SCALE, GAP * SCALE)))
const H = rows.reduce((s, r) => s + Math.max(...r.map((i) => i.h)) * SCALE + GAP * SCALE, GAP * SCALE)
const px = new Uint8Array(W * H * 4)
for (let i = 0; i < W * H; i++) px.set([...BG, 255], i * 4)
let oy = GAP * SCALE
for (const r of rows) {
  let ox = GAP * SCALE
  for (const img of r) {
    for (let y = 0; y < img.h * SCALE; y++)
      for (let x = 0; x < img.w * SCALE; x++) {
        const si = (Math.floor(y / SCALE) * img.w + Math.floor(x / SCALE)) * 4
        if (img.data[si + 3]) px.set(img.data.subarray(si, si + 4), ((oy + y) * W + ox + x) * 4)
      }
    ox += img.w * SCALE + GAP * SCALE
  }
  oy += Math.max(...r.map((i) => i.h)) * SCALE + GAP * SCALE
}

// minimal PNG encoder
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (type: string, data: Uint8Array) => {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0); out.write(type, 4, 'ascii'); Buffer.from(data).copy(out, 8)
  out.writeUInt32BE(crc(new Uint8Array(out.subarray(4, 8 + data.length))), 8 + data.length)
  return out
}
const raw = Buffer.alloc((W * 4 + 1) * H)
for (let y = 0; y < H; y++) { raw[y * (W * 4 + 1)] = 0; Buffer.from(px.subarray(y * W * 4, (y + 1) * W * 4)).copy(raw, y * (W * 4 + 1) + 1) }
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6
writeFileSync(process.argv[2] ?? 'sprites.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array())]))
console.log(`wrote ${W}x${H}`)
