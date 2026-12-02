import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { skyAt, TOD_HOUR, type Season, type SkyState, type Weather } from '../lib/sky'
import { skyPrefs, urlOverride } from '../lib/skyPrefs'
import type { TimeOfDay } from '../lib/time'

export function useSkyPrefs() {
  return useSyncExternalStore(skyPrefs.subscribe, skyPrefs.get, skyPrefs.get)
}

/** Minute-by-minute sky. `tod` pins a moment (previews); otherwise Settings, then the URL, then the clock. */
export function useSky(tod?: TimeOfDay, pin: { hour?: number; weather?: Weather; season?: Season } = {}): SkyState {
  const prefs = useSkyPrefs()
  const [now, setNow] = useState(() => new Date())
  const pinned = tod ?? (prefs.mode !== 'live' ? prefs.mode : undefined)
  const { hour, weather, season } = pin
  useEffect(() => {
    if (pinned) return
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') setNow(new Date())
    }, 60_000)
    const wake = () => document.visibilityState === 'visible' && setNow(new Date())
    document.addEventListener('visibilitychange', wake)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [pinned])
  const minute = Math.floor(now.getTime() / 60_000)
  return useMemo(() => {
    const o = urlOverride(window.location.search)
    const d = new Date(minute * 60_000)
    return skyAt(d, {
      hour: hour ?? o.hour ?? (pinned ? TOD_HOUR[pinned] : undefined),
      season: season ?? o.season,
      weather: weather ?? o.weather ?? (prefs.weather ? undefined : 'none'),
    })
  }, [minute, pinned, prefs.weather, hour, weather, season])
}
