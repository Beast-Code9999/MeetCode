import { describe, expect, it } from 'vitest'
import { BIOME_BY_SPECIES, BIOMES, buildBiome, type BiomeId } from './biomes'
import { contrast, hexToOklch, luminance, oklchToHex, rehue } from './color'
import { SPECIES_LIST } from './critters'
import { seasonOf, skyAt, weatherAt } from './sky'
import { activeThemeId, specOf, THEME_BY_SPECIES, themeLock, themeVars } from './themes'
import type { Cosmetic } from './types'
import schemaSql from '../../supabase/schema.sql?raw'

const at = (h: number, m = 0) => new Date(2026, 11, 2, h, m)

describe('colour maths', () => {
  it('round-trips hex through OKLCH', () => {
    for (const hex of ['#5cc531', '#0c1611', '#ffc53d', '#3fb2e8', '#ffffff', '#000000']) expect(oklchToHex(hexToOklch(hex))).toBe(hex)
  })
  it('re-hueing keeps lightness (so contrast holds)', () => {
    const base = hexToOklch('#5cc531')
    for (const h of [0, 60, 200, 300]) expect(Math.abs(hexToOklch(rehue('#5cc531', h)).l - base.l)).toBeLessThan(0.01)
  })
})

describe('living sky (§26.1)', () => {
  it('is dark at night, bright at noon, warm at sunset', () => {
    const clear = { weather: 'none' } as const
    expect(luminance(skyAt(at(23), clear).bands[2])).toBeLessThan(0.03)
    expect(luminance(skyAt(at(12), clear).bands[2])).toBeGreaterThan(0.3)
    const dusk = skyAt(at(18, 30), clear).bands[5]
    const [r, , b] = [parseInt(dusk.slice(1, 3), 16), 0, parseInt(dusk.slice(5, 7), 16)]
    expect(r).toBeGreaterThan(b)
  })
  it('changes gradually: no jumps between neighbouring minutes', () => {
    for (let m = 0; m < 24 * 60; m += 1) {
      const a = skyAt(at(0, m), { weather: 'none' }).bands[3]
      const b = skyAt(at(0, m + 1), { weather: 'none' }).bands[3]
      expect(contrast(a, b)).toBeLessThan(1.12)
    }
  })
  it('moves the sun east → west by day and shows the moon at night', () => {
    const morning = skyAt(at(8), { weather: 'none' }).sun!
    const arvo = skyAt(at(16), { weather: 'none' }).sun!
    expect(morning.x).toBeLessThan(arvo.x)
    expect(skyAt(at(12), { weather: 'none' }).sun!.y).toBeLessThan(morning.y)
    expect(skyAt(at(23), { weather: 'none' }).sun).toBeNull()
    expect(skyAt(at(23), { weather: 'none' }).moon).not.toBeNull()
    expect(skyAt(at(23), { weather: 'none' }).stars).toBe(1)
  })
  it('follows the Darwin seasons', () => {
    expect(seasonOf(new Date(2026, 6, 1))).toBe('dry')
    expect(seasonOf(new Date(2026, 9, 1))).toBe('buildup')
    expect(seasonOf(new Date(2026, 0, 1))).toBe('wet')
  })
  it('weather is shared (same hour → same sky) and seasonal', () => {
    expect(weatherAt(at(15, 5))).toBe(weatherAt(at(15, 50)))
    const count = (month: number, w: string) => {
      let n = 0
      for (let d = 1; d <= 28; d++) for (let h = 0; h < 24; h += 2) if (weatherAt(new Date(2026, month, d, h)) === w) n++
      return n
    }
    expect(count(0, 'storm')).toBeGreaterThan(0) // wet season storms
    expect(count(6, 'storm')).toBe(0) // none in the dry
    expect(count(6, 'haze')).toBeGreaterThan(0) // burn-off smoke
  })
  it('rainbows only come after rain, in daylight', () => {
    for (let d = 1; d <= 28; d++) for (let h = 0; h < 24; h++) {
      const date = new Date(2027, 0, d, h)
      if (weatherAt(date) === 'rainbow') {
        expect(h).toBeGreaterThanOrEqual(7)
        expect(h).toBeLessThan(18)
      }
    }
  })
  it('storms darken the day', () => {
    expect(luminance(skyAt(at(15), { weather: 'storm' }).bands[0])).toBeLessThan(luminance(skyAt(at(15), { weather: 'clear' }).bands[0]))
  })
})

describe('critter homes (§26.2)', () => {
  it('every species has a home', () => {
    for (const sp of SPECIES_LIST) expect(BIOMES[BIOME_BY_SPECIES[sp.id]]).toBeTruthy()
  })
  it('builds every biome deterministically and inside the frame', () => {
    for (const id of Object.keys(BIOMES) as BiomeId[]) for (const [w, h] of [[200, 64], [160, 100]]) {
      const a = buildBiome(id, w, h, 7)
      expect(JSON.stringify(buildBiome(id, w, h, 7).mid)).toBe(JSON.stringify(a.mid))
      expect(a.horizon).toBeGreaterThan(h * 0.4)
      expect(a.horizon).toBeLessThan(h)
      const all = [...a.far, ...a.ground, ...a.mid, ...a.near]
      expect(all.length).toBeGreaterThan(20)
      expect(all.length).toBeLessThan(2500) // keep the SVG light
      for (const p of all) {
        expect(Number.isInteger(p.x) && Number.isInteger(p.y)).toBe(true)
        expect(p.x + p.w).toBeGreaterThan(-20)
        expect(p.x).toBeLessThan(w + 20)
      }
      expect(a.peek.x).toBeGreaterThan(0)
      expect(a.peek.y).toBeLessThan(h)
    }
  })
})

// Themes live in schema.sql (cosmetics, type app_theme). Parse them so every shipped theme is checked.
const THEMES: Cosmetic[] = [...schemaSql.matchAll(/\('(app-[a-z-]+)', 'app_theme', '((?:[^']|'')+)', '(\{[^}]*\})', '(\w+)'\)/g)]
  .map((m) => ({ id: m[1], type: 'app_theme', name: m[2].replace("''", "'"), data: JSON.parse(m[3]), source: m[4] }))

describe('app themes (§26.3)', () => {
  it('ships critter, rank and shop themes', () => {
    expect(THEMES.length).toBeGreaterThanOrEqual(19)
    for (const sp of SPECIES_LIST) expect(THEMES.find((t) => t.id === THEME_BY_SPECIES[sp.id])?.data.species).toBe(sp.id)
    expect(new Set(THEMES.filter((t) => t.source === 'tier').map((t) => t.data.tier))).toEqual(new Set([1, 2, 3, 4, 5, 6]))
    expect(THEMES.filter((t) => t.source === 'shop').every((t) => (t.data.price ?? 0) > 0)).toBe(true)
  })
  it('the billabong theme is the untouched original', () => {
    expect(themeVars(specOf(THEMES.find((t) => t.id === 'app-billabong')))).toEqual({})
  })
  it.each(THEMES.map((t) => [t.name, t] as const))('%s stays readable', (_, t) => {
    const v = themeVars(specOf(t))
    const c = (k: string) => v[k]
    if (t.id === 'app-billabong') return
    expect(contrast(c('--color-zinc-300'), c('--color-zinc-900'))).toBeGreaterThanOrEqual(7) // body copy
    expect(contrast(c('--color-zinc-400'), c('--color-zinc-950'))).toBeGreaterThanOrEqual(4.5) // secondary text
    expect(contrast(c('--color-zinc-100'), c('--s-panel-fill'))).toBeGreaterThanOrEqual(7) // text on cards
    expect(contrast(c('--a-text'), c('--a-fill'))).toBeGreaterThanOrEqual(4.5) // primary button label
    expect(contrast(c('--color-croc-300'), c('--color-zinc-950'))).toBeGreaterThanOrEqual(4.5) // accent text
    expect(contrast(c('--color-zinc-950'), c('--color-croc-500'))).toBeGreaterThanOrEqual(4.5) // selected chips
  })
  it('picks the equipped theme, else your critter’s', () => {
    expect(activeThemeId(undefined, 'roo')).toBe('app-red-centre')
    expect(activeThemeId('app-firefly', 'roo')).toBe('app-firefly')
    expect(activeThemeId(undefined, undefined)).toBe('app-billabong')
  })
  it('locks rank themes until the tier and shop themes until bought', () => {
    const firefly = THEMES.find((t) => t.id === 'app-firefly')!
    const jelly = THEMES.find((t) => t.id === 'app-box-jelly')!
    expect(themeLock(firefly, new Set(), 2).locked).toBe(true)
    expect(themeLock(firefly, new Set(), 3).locked).toBe(false)
    expect(themeLock(jelly, new Set(), 6).locked).toBe(true)
    expect(themeLock(jelly, new Set(['app-box-jelly']), 0).locked).toBe(false)
    expect(themeLock(THEMES.find((t) => t.id === 'app-spinifex')!, new Set(), 0).locked).toBe(false)
  })
})
