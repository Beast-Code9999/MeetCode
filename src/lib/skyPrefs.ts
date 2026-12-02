// Per-device sky settings (Settings → Billabong sky). Stored in localStorage; scenes update live.
import type { TimeOfDay } from './time'
import type { Season, Weather } from './sky'

export type SkyMode = 'live' | TimeOfDay
export interface SkyPrefs {
  mode: SkyMode
  weather: boolean
  wildlife: boolean
}

const KEY = 'meetcode-sky'
const DEFAULTS: SkyPrefs = { mode: 'live', weather: true, wildlife: true }
const listeners = new Set<() => void>()

function read(): SkyPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SkyPrefs> | null
    return { ...DEFAULTS, ...(v ?? {}) }
  } catch {
    return DEFAULTS
  }
}

let current: SkyPrefs = typeof window === 'undefined' ? DEFAULTS : read()

export const skyPrefs = {
  get: () => current,
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => void listeners.delete(fn)
  },
  set(patch: Partial<SkyPrefs>) {
    current = { ...current, ...patch }
    try {
      localStorage.setItem(KEY, JSON.stringify(current))
    } catch {
      /* private mode: keep it for this tab */
    }
    listeners.forEach((l) => l())
  },
}

/** `?hour=18.5&weather=storm&season=wet` previews any sky (handy for screenshots and showing mates). */
export interface SkyOverride {
  hour?: number
  weather?: Weather
  season?: Season
}
const WEATHERS: Weather[] = ['clear', 'cloudy', 'rain', 'storm', 'rainbow', 'haze']
const SEASONS: Season[] = ['dry', 'buildup', 'wet']

export function urlOverride(search: string): SkyOverride {
  const q = new URLSearchParams(search)
  const hour = q.get('hour') !== null ? Number(q.get('hour')) : NaN
  const weather = q.get('weather') as Weather | null
  const season = q.get('season') as Season | null
  return {
    hour: Number.isFinite(hour) && hour >= 0 && hour <= 24 ? hour : undefined,
    weather: weather && WEATHERS.includes(weather) ? weather : undefined,
    season: season && SEASONS.includes(season) ? season : undefined,
  }
}
