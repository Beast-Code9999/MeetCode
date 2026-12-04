import schemaSql from '../../supabase/schema.sql?raw'
import { describe, expect, it } from 'vitest'
import {
  artSize, clampPlace, cleanLayout, DEN_ITEMS, DEN_PALETTE, denArt, drawOrder, FLOOR_IDS, MAX_ITEMS, newSpot, ROOM_H, ROOM_W,
  STARTER_LAYOUT, SURFACE_PRICES, surfaceGrid, WALL_H, WALL_IDS,
} from './den'

describe('den art', () => {
  it('draws every item with known colours and a sane size', () => {
    for (const d of DEN_ITEMS) {
      const g = denArt(d.art)
      const { w, h } = artSize(d.art)
      expect(w, d.id).toBeGreaterThan(8)
      expect(h, d.id).toBeGreaterThan(8)
      expect(w, d.id).toBeLessThan(ROOM_W / 2)
      if (d.layer === 'wall') expect(h, d.id).toBeLessThan(WALL_H - 4)
      for (const row of g) for (const c of row) if (c !== '.') expect(DEN_PALETTE[c], `${d.id} uses "${c}"`).toBeDefined()
    }
    for (const id of WALL_IDS) for (const row of surfaceGrid('wall', id).grid) for (const c of row) if (c !== '.') expect(DEN_PALETTE[c], `wall ${id}`).toBeDefined()
    for (const id of FLOOR_IDS) for (const row of surfaceGrid('floor', id).grid) for (const c of row) if (c !== '.') expect(DEN_PALETTE[c], `floor ${id}`).toBeDefined()
  })
})

describe('placement', () => {
  it('keeps wall things on the wall and floor things on the floor', () => {
    const poster = clampPlace({ i: 'den-poster_hello', x: -20, y: 110 })
    expect(poster.x).toBe(0)
    expect(poster.y + artSize('poster_hello').h).toBeLessThanOrEqual(WALL_H)
    const bed = clampPlace({ i: 'den-bed', x: 500, y: 0 })
    expect(bed.x + artSize('bed').w).toBe(ROOM_W)
    expect(bed.y + artSize('bed').h).toBeGreaterThan(WALL_H)
    const rug = clampPlace({ i: 'den-rug_round', x: 10, y: 0 })
    expect(rug.y).toBeGreaterThanOrEqual(WALL_H)
    expect(clampPlace({ i: 'den-crate', x: 10.6, y: 200, f: true })).toMatchObject({ x: 11, y: ROOM_H - artSize('crate').h - 1, f: true })
  })
  it('new things land inside the room', () => {
    for (const d of DEN_ITEMS) expect(clampPlace(newSpot(d.id, []))).toEqual(newSpot(d.id, []))
  })
  it('draws wall, then rugs, then floor items back to front', () => {
    const order = drawOrder([
      { i: 'den-bed', x: 0, y: 85 }, { i: 'den-rug_round', x: 0, y: 100 }, { i: 'den-crate', x: 0, y: 70 }, { i: 'den-window', x: 0, y: 5 },
    ]).map((p) => p.i)
    expect(order).toEqual(['den-window', 'den-rug_round', 'den-crate', 'den-bed'])
  })
  it('cleans a layout like the server does', () => {
    const owned = new Set(['den-desk'])
    const out = cleanLayout([
      { i: 'den-desk', x: 10, y: 80 }, { i: 'den-desk', x: 40, y: 80 }, { i: 'den-arcade', x: 0, y: 60 }, { i: 'den-crate', x: 5, y: 999 }, { i: 'nope', x: 0, y: 0 },
    ], owned)
    expect(out.map((p) => p.i)).toEqual(['den-desk', 'den-crate'])
    expect(cleanLayout(Array.from({ length: 60 }, () => ({ i: 'den-crate', x: 0, y: 90 })), owned)).toHaveLength(1)
    expect(MAX_ITEMS).toBe(40)
    expect(cleanLayout(STARTER_LAYOUT, new Set())).toEqual(STARTER_LAYOUT)
  })
})

describe('catalogue', () => {
  it('matches the den rows in supabase/schema.sql', () => {
    const sql = schemaSql
    const rows = new Map([...sql.matchAll(/\('((?:den|wall|floor)-[a-z_]+)', 'den', '((?:[^']|'')+)', '(\{[^']*\})', '(shop|starter)'\)/g)].map((m) => [m[1], { data: JSON.parse(m[3]), source: m[4] }]))
    for (const d of DEN_ITEMS) {
      const r = rows.get(d.id)
      expect(r, d.id).toBeDefined()
      expect(r!.data).toMatchObject({ price: d.price, art: d.art, layer: d.layer })
      expect(r!.source).toBe(d.price ? 'shop' : 'starter')
    }
    for (const [id, price] of Object.entries(SURFACE_PRICES)) expect(rows.get(id)?.data.price, id).toBe(price)
    expect(rows.size).toBe(DEN_ITEMS.length + Object.keys(SURFACE_PRICES).length)
  })
  it('has a price mix: cheap things plus big goals', () => {
    const prices = DEN_ITEMS.map((d) => d.price).filter(Boolean)
    expect(prices.filter((p) => p <= 80).length).toBeGreaterThanOrEqual(8)
    expect(prices.filter((p) => p >= 500).length).toBeGreaterThanOrEqual(2)
  })
})
