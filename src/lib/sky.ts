// SPEC §26 The living billabong: a continuous Top End sky on the viewer's own clock, Darwin seasons and
// weather everyone in the group shares (weather is seeded by the hour, so mates see the same storm).
import { mix, multiply } from './color'
import type { TimeOfDay } from './time'

export type Season = 'dry' | 'buildup' | 'wet'
export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'rainbow' | 'haze'

interface Key {
  at: number
  /** 6 sky bands, top → horizon */
  bands: string[]
  /** multiply colour for scenery (white = full daylight) */
  light: string
  water: string
}

// Keyframes through a Darwin day (hours). Colours blend smoothly between neighbours.
const NIGHT: Omit<Key, 'at'> = { bands: ['#070b1f', '#0b1230', '#111a40', '#17224d', '#1d2b58', '#233461'], light: '#46527e', water: '#0f1c38' }
const KEYS: Key[] = [
  { at: 0, ...NIGHT },
  { at: 5.1, ...NIGHT },
  { at: 6.0, bands: ['#1c2552', '#3a3f7a', '#6e5490', '#b06c94', '#ec9580', '#ffbb86'], light: '#a48eb4', water: '#3d4a7c' },
  { at: 6.9, bands: ['#3b6fc0', '#5e8fd2', '#8fb0dc', '#c7c3cf', '#f6cfa6', '#ffe0a8'], light: '#f2dcc8', water: '#3f7f95' },
  { at: 8.6, bands: ['#2f8fe8', '#45a3f2', '#62b6f7', '#86c9fb', '#a8dcfc', '#c9ecfd'], light: '#ffffff', water: '#2a9d8f' },
  { at: 15.6, bands: ['#2f8fe8', '#45a3f2', '#62b6f7', '#86c9fb', '#a8dcfc', '#c9ecfd'], light: '#ffffff', water: '#2a9d8f' },
  { at: 17.3, bands: ['#3c7fd0', '#6b9fd8', '#a7b8cf', '#e3c39a', '#ffcf7a', '#ffdd8c'], light: '#ffe3bd', water: '#3d8f88' },
  { at: 18.45, bands: ['#2a1f5c', '#53307a', '#93407f', '#d9566b', '#ff7f4f', '#ffb257'], light: '#e2a39b', water: '#6b3d63' },
  { at: 19.3, bands: ['#121845', '#1e2462', '#33327a', '#4c3f88', '#6a4f8e', '#8a5f8f'], light: '#7d7fb2', water: '#2a2f5e' },
  { at: 20.4, ...NIGHT },
  { at: 24, ...NIGHT },
]

const SUNRISE = 6.45
const SUNSET = 18.7

export interface SkyState {
  hour: number
  tod: TimeOfDay
  /** e.g. "Golden hour" */
  label: string
  bands: string[]
  light: string
  water: [string, string]
  glint: string
  /** sun/moon position: x 0..1 across, y 0..1 from top to horizon */
  sun: { x: number; y: number; color: string } | null
  moon: { x: number; y: number } | null
  /** 0..1 star visibility */
  stars: number
  /** fireflies + glowing windows */
  dark: boolean
  season: Season
  weather: Weather
  cloud: { color: string; opacity: number; count: number }
}

const smooth = (t: number) => t * t * (3 - 2 * t)

function keyAt(h: number): Omit<Key, 'at'> {
  const i = Math.max(0, KEYS.findIndex((k) => k.at > h) - 1)
  const a = KEYS[i]
  const b = KEYS[i + 1] ?? KEYS[i]
  const t = b.at === a.at ? 0 : smooth((h - a.at) / (b.at - a.at))
  return { bands: a.bands.map((c, j) => mix(c, b.bands[j], t)), light: mix(a.light, b.light, t), water: mix(a.water, b.water, t) }
}

export function todOf(h: number): TimeOfDay {
  if (h >= 5.3 && h < 7.6) return 'dawn'
  if (h >= 7.6 && h < 17.9) return 'day'
  if (h >= 17.9 && h < 19.8) return 'dusk'
  return 'night'
}

function labelOf(h: number): string {
  if (h < 4.5 || h >= 21) return 'Night'
  if (h < 6.1) return 'First light'
  if (h < 7.6) return 'Sunrise'
  if (h < 11) return 'Morning'
  if (h < 14) return 'Midday'
  if (h < 16.8) return 'Arvo'
  if (h < 18.2) return 'Golden hour'
  if (h < 19.1) return 'Sunset'
  return 'Twilight'
}

/** Darwin seasons by month: dry (May–Sep), the build-up (Oct–Nov), the wet (Dec–Apr). */
export function seasonOf(d: Date): Season {
  const m = d.getMonth() + 1
  if (m >= 5 && m <= 9) return 'dry'
  if (m === 10 || m === 11) return 'buildup'
  return 'wet'
}

/** Small deterministic hash → [0, 1). */
export function hash01(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  h ^= h >>> 13
  h = Math.imul(h, 0x5bd1e995)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

/** Raw weather for a 2-hour block, before the rainbow rule. */
function blockWeather(season: Season, block: number, r: number): Weather {
  const arvo = block >= 7 && block <= 9 // 14:00–20:00: Top End storms roll in late in the day
  if (season === 'wet') {
    if (arvo) return r < 0.32 ? 'storm' : r < 0.52 ? 'rain' : r < 0.78 ? 'cloudy' : 'clear'
    return r < 0.18 ? 'rain' : r < 0.5 ? 'cloudy' : 'clear'
  }
  if (season === 'buildup') {
    if (arvo) return r < 0.2 ? 'storm' : r < 0.45 ? 'cloudy' : r < 0.6 ? 'haze' : 'clear'
    return r < 0.25 ? 'haze' : r < 0.45 ? 'cloudy' : 'clear'
  }
  return r < 0.28 ? 'haze' : r < 0.34 ? 'cloudy' : 'clear' // dry: clear skies, burn-off smoke
}

/** Shared weather: same date + 2-hour block → same sky for everyone. A rainbow follows a storm on daylight hours. */
export function weatherAt(d: Date): Weather {
  const season = seasonOf(d)
  const day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
  const block = Math.floor(d.getHours() / 2)
  const now = blockWeather(season, block, hash01(`${day}:${block}`))
  if (block > 0 && (now === 'clear' || now === 'cloudy') && d.getHours() >= 7 && d.getHours() < 18) {
    const before = blockWeather(season, block - 1, hash01(`${day}:${block - 1}`))
    if ((before === 'storm' || before === 'rain') && hash01(`${day}:${block}:bow`) < 0.6) return 'rainbow'
  }
  return now
}

const STORM = ['#3a4256', '#465066', '#535d73', '#636c80', '#737b8c', '#848b98']
const SMOKE = '#d8a878'

export interface SkyOptions {
  /** force an hour (0..24) instead of the clock */
  hour?: number
  weather?: Weather | 'none'
  season?: Season
}

export function skyAt(d: Date, opts: SkyOptions = {}): SkyState {
  const hour = opts.hour ?? d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600
  const season = opts.season ?? seasonOf(d)
  const wx: Weather = opts.weather === 'none' ? 'clear' : (opts.weather ?? weatherAt(d))
  const k = keyAt(hour)
  let { bands, light } = k
  let water = k.water

  // weather tints
  const grey = wx === 'storm' ? 0.62 : wx === 'rain' ? 0.42 : wx === 'cloudy' ? 0.16 : 0
  if (grey) {
    const g = (c: string, i: number) => mix(c, multiply(STORM[i], mix('#ffffff', light, 0.85)), grey)
    bands = bands.map(g)
    light = mix(light, multiply('#a3acbd', light), grey)
    water = mix(water, '#3b4d5c', grey * 0.6)
  }
  if (wx === 'haze') {
    bands = bands.map((c, i) => mix(c, multiply(SMOKE, light), 0.12 + i * 0.05))
    light = mix(light, multiply('#ffe0c0', light), 0.5)
  }

  // sun & moon arcs
  const st = (hour - SUNRISE) / (SUNSET - SUNRISE)
  const sunUp = st > -0.04 && st < 1.04
  const sunHigh = Math.sin(Math.PI * Math.min(1, Math.max(0, st)))
  const sun = sunUp && wx !== 'storm'
    ? { x: 0.06 + 0.88 * st, y: 1 - sunHigh * 0.82, color: mix(wx === 'haze' ? '#ff7a3c' : '#ff9a3c', '#fff3a8', Math.min(1, sunHigh * 1.6)) }
    : null
  const nightLen = 24 - (SUNSET - SUNRISE) - 0.9
  const mt = (((hour - SUNSET - 0.45 + 24) % 24) / nightLen)
  const moon = mt >= 0 && mt <= 1 && grey < 0.5 ? { x: 0.08 + 0.84 * mt, y: 1 - Math.sin(Math.PI * mt) * 0.78 } : null

  const stars = grey >= 0.4 ? 0 : hour < 5.4 || hour > 20.2 ? 1 : hour < 6.2 ? (6.2 - hour) / 0.8 : hour > 19.2 ? (hour - 19.2) / 1 : 0
  const dark = hour < 6 || hour > 19

  const water0 = multiply(mix(water, bands[4], 0.25), mix('#ffffff', light, 0.4))
  const water1 = mix(water0, '#000000', 0.18)
  const glint = sun ? mix('#ffffff', sun.color, 0.6) : moon ? '#c8d6ff' : '#9fb8ff'

  const cloud = {
    color: wx === 'storm' ? multiply('#4a5266', mix('#ffffff', light, 0.5)) : multiply('#ffffff', mix('#ffffff', light, 0.8)),
    opacity: wx === 'storm' ? 0.95 : wx === 'rain' ? 0.85 : dark ? 0.3 : 0.88,
    count: wx === 'storm' ? 9 : wx === 'rain' ? 7 : wx === 'cloudy' ? 7 : wx === 'rainbow' ? 4 : wx === 'haze' ? 1 : 3,
  }

  return { hour, tod: todOf(hour), label: labelOf(hour), bands, light, water: [water0, water1], glint, sun, moon, stars: Math.max(0, Math.min(1, stars)), dark, season, weather: wx, cloud }
}

/** The four classic moments, for previews and the "always …" sky setting. */
export const TOD_HOUR: Record<TimeOfDay, number> = { dawn: 6.35, day: 12, dusk: 18.55, night: 23 }
