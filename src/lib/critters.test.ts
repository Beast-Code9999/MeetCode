import { describe, expect, it } from 'vitest'
import functionsSql from '../../supabase/functions.sql?raw'
import { SPECIES, SPECIES_LIST, speciesById } from './critters'
import { compose, height, width, type Grid } from './pixel'
import { AVATAR_H, AVATAR_W, critterAvatar, critterMascot, critterPalette, critterPeek, HATS, SKINS } from './sprites'
import type { Eye, Mouth } from './draw'

const EYES: Eye[] = ['open', 'blink', 'happy', 'sad', 'angry', 'wide', 'sleep', 'wink', 'dead']
const MOUTHS: Mouth[] = ['smile', 'grin', 'open', 'chomp', 'flat', 'o']
const chars = (g: Grid) => new Set(g.join('').replace(/\./g, ''))
const diff = (a: Grid, b: Grid) => a.reduce((n, row, y) => n + [...row].filter((c, x) => c !== b[y][x]).length, 0)

describe('the critter cast', () => {
  it('has the croc mascot plus eight Top End friends, and unknown ids fall back to Chomp', () => {
    expect(SPECIES_LIST.map((s) => s.id)).toEqual(['croc', 'roo', 'kooka', 'frilly', 'frog', 'barra', 'crab', 'python', 'cocky'])
    expect(speciesById('dropbear').id).toBe('croc')
    expect(speciesById(null).defaultName).toBe('Chomp')
  })

  it('matches the server: same species and default names as critter_default_name() in functions.sql', () => {
    const sql = functionsSql
    const fn = sql.slice(sql.indexOf('function public.critter_default_name'), sql.indexOf('function public.set_critter'))
    const pairs = Object.fromEntries([...fn.matchAll(/when '([a-z]+)' then '([^']+)'/g)].map((m) => [m[1], m[2]]))
    expect(pairs).toEqual(Object.fromEntries(SPECIES_LIST.map((s) => [s.id, s.defaultName])))
  })

  for (const sp of SPECIES_LIST) {
    describe(sp.name, () => {
      it('draws every expression inside the avatar box, with a face that changes', () => {
        const idle = sp.head({})
        expect(width(idle)).toBeLessThanOrEqual(AVATAR_W)
        expect(height(idle)).toBeLessThanOrEqual(AVATAR_H)
        for (const eye of EYES) for (const mouth of MOUTHS) {
          const g = sp.head({ eye, mouth, blush: true, tear: true })
          expect(new Set(g.map((r) => r.length)).size, `${eye}/${mouth} rectangular`).toBe(1)
        }
        // closed/happy eyes must still be visible (drawn on the body, not floating in space)
        expect(diff(sp.head({ eye: 'happy' }), sp.head({ eye: 'blink' }))).toBeGreaterThan(0)
        expect(diff(sp.head({ mouth: 'chomp' }), sp.head({ mouth: 'flat' }))).toBeGreaterThan(0)
      })

      it('wears every hat visibly (no hat lands off-canvas or fully hidden)', () => {
        const bare = critterAvatar(sp.id, {})
        for (const h of Object.keys(HATS)) {
          const worn = critterAvatar(sp.id, {}, h)
          expect([width(worn), height(worn)]).toEqual([AVATAR_W, AVATAR_H])
          // most of the hat's own pixels must show up in the composed avatar
          const hatPixels = HATS[h].grid.join('').replace(/\./g, '').length
          expect(diff(worn, bare), `${sp.id} + ${h}`).toBeGreaterThan(hatPixels * 0.5)
        }
      })

      it('has a full body (with the head pasted where it says), and a peek', () => {
        const { grid, hx, hy } = sp.body({}, 0)
        expect(width(grid)).toBeGreaterThan(28)
        const head = sp.head({})
        expect(hx + width(head)).toBeLessThanOrEqual(width(grid))
        expect(hy + height(head)).toBeLessThanOrEqual(height(grid))
        expect(height(critterMascot(sp.id, { eye: 'happy', mouth: 'chomp' }, 'crown', 1))).toBe(height(grid) + 9)
        expect(critterPeek(sp.id).length).toBeLessThan(height(head))
      })

      it('every pixel has a colour in every skin', () => {
        const used = new Set<string>()
        for (const eye of EYES) for (const mouth of MOUTHS) for (const c of chars(sp.head({ eye, mouth, blush: true, tear: true }))) used.add(c)
        for (const c of chars(sp.body({}, 0).grid)) used.add(c)
        for (const c of chars(sp.body({}, 1).grid)) used.add(c)
        for (const h of Object.values(HATS)) for (const c of chars(compose(40, 20, [{ grid: h.grid }]))) used.add(c)
        for (const s of SKINS) {
          const pal = critterPalette(sp.id, s.id)
          for (const c of used) expect(pal[c], `${sp.id}/${s.id} '${c}'`).toMatch(/^#[0-9a-f]{6}$/i)
        }
      })

      it('skins recolour the body but keep signature features', () => {
        const natural = critterPalette(sp.id, 'classic')
        const blue = critterPalette(sp.id, 'ocean')
        expect(blue.G).not.toBe(natural.G)
        for (const k of Object.keys(natural)) if (!sp.skinKeys.includes(k) && k !== 'P') expect(blue[k], k).toBe(natural[k])
      })
    })
  }

  it('signature features survive skins (the frill stays orange, the cockatoo crest stays yellow)', () => {
    expect(critterPalette('frilly', 'midnight').S).toBe(SPECIES.frilly.palette.S)
    expect(critterPalette('cocky', 'ocean').S).toBe(SPECIES.cocky.palette.S)
  })
})
