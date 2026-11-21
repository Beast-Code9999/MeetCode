import { describe, expect, it } from 'vitest'
import { compose, flipX, outline, patch, toPaths, width } from './pixel'
import { crocAvatar, crocMascot, HATS, ICONS, SKINS, TIER_HATS } from './sprites'

describe('pixel engine', () => {
  it('outline grows the canvas by 1px and rings the shape', () => {
    expect(outline(['X'])).toEqual(['.o.', 'oXo', '.o.'])
    expect(outline(['X'], 'o', true)).toEqual(['ooo', 'oXo', 'ooo'])
  })
  it('compose layers; transparent pixels never overwrite', () => {
    expect(compose(3, 1, [{ grid: ['AAA'] }, { grid: ['.B.'] }])).toEqual(['ABA'])
    expect(compose(2, 2, [{ grid: ['C'], x: 1, y: 1 }])).toEqual(['..', '.C'])
  })
  it('patch and flipX', () => {
    expect(patch(['abc'], { 0: '.X_' })).toEqual(['aX.'])
    expect(flipX(['ab.'])).toEqual(['.ba'])
  })
  it('toPaths merges horizontal runs per colour', () => {
    const p = toPaths(['AAB'], { A: '#111111', B: '#222222' })
    expect(p).toEqual([{ color: '#111111', d: 'M0 0h2v1h-2z' }, { color: '#222222', d: 'M2 0h1v1h-1z' }])
  })
})

describe('croc art', () => {
  it('every tier has an evolution hat and every hat composes', () => {
    expect(TIER_HATS).toHaveLength(7)
    for (const h of Object.keys(HATS)) expect(width(crocAvatar({}, h))).toBeGreaterThan(20)
    expect(width(crocMascot({ eye: 'happy', mouth: 'chomp' }, 'crown'))).toBeGreaterThan(60)
  })
  it('skins only recolour semantic croc pixels', () => {
    for (const s of SKINS) expect(Object.keys(s.colors).sort()).toEqual(expect.arrayContaining(['B', 'G', 'H', 'S', 'b', 'g']))
    expect(SKINS.filter((s) => s.free).map((s) => s.id)).toEqual(['classic', 'saltie', 'ocean', 'hibiscus'])
  })
  it('icons are non-empty and rectangular-ish', () => {
    for (const [name, g] of Object.entries(ICONS)) expect(g.length, name).toBeGreaterThan(3)
  })
})
