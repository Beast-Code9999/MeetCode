// Per-device preferences for the social layer, in ONE store so a future Settings hub can list them all.
// (Older per-feature stores: skyPrefs, sfx, codeHelp/prefs. New toggles go here.)

export type ChatPopups = 'all' | 'mentions' | 'off'
export interface Prefs {
  /** 💬 Swamp Chat messages pop up on other pages */
  chatPopups: ChatPopups
  /** 🔥 game moments (first bloods, rank-ups, duels…) appear in Swamp Chat */
  chatMoments: boolean
  /** 👥 mates stand on your home quest map */
  matesOnMap: boolean
}

const KEY = 'meetcode:prefs'
const DEFAULTS: Prefs = { chatPopups: 'all', chatMoments: true, matesOnMap: true }
const listeners = new Set<() => void>()

function read(): Prefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Prefs> | null
    if (v) return { ...DEFAULTS, ...v }
    // one-off migration from the old quest-map toggle
    const old = localStorage.getItem('meetcode:quest-friends')
    return { ...DEFAULTS, matesOnMap: old ? !old.includes('off') : true }
  } catch {
    return DEFAULTS
  }
}

let current: Prefs = typeof window === 'undefined' ? DEFAULTS : read()

export const prefs = {
  get: () => current,
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => void listeners.delete(fn)
  },
  set(patch: Partial<Prefs>) {
    current = { ...current, ...patch }
    try {
      localStorage.setItem(KEY, JSON.stringify(current))
    } catch {
      /* private mode: keep it for this tab */
    }
    listeners.forEach((l) => l())
  },
}
