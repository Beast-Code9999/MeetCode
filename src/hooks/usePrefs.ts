import { useSyncExternalStore } from 'react'
import { prefs, type Prefs } from '../lib/prefs'

/** Live per-device preferences (chat pop-ups, campfire moments, mates on the map…). */
export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void] {
  const p = useSyncExternalStore(prefs.subscribe, prefs.get, prefs.get)
  return [p, prefs.set]
}
