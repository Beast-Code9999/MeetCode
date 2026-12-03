// Code hints preferences (per device): how chatty the editor is, and whether you've seen the intro.
export type HintMode = 'gentle' | 'full' | 'off'

const KEY = 'meetcode:code-hints'
const INTRO = 'meetcode:code-hints-intro'
const listeners = new Set<() => void>()

const read = (): HintMode => {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'full' || v === 'off' ? v : 'gentle'
  } catch {
    return 'gentle'
  }
}
let mode: HintMode = typeof window === 'undefined' ? 'gentle' : read()

export const hintPrefs = {
  get: () => mode,
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => void listeners.delete(fn)
  },
  set(m: HintMode) {
    mode = m
    try {
      localStorage.setItem(KEY, m)
    } catch {
      /* private mode */
    }
    listeners.forEach((l) => l())
  },
}

export const HINT_MODES: { id: HintMode; label: string; blurb: string }[] = [
  { id: 'gentle', label: 'Gentle', blurb: 'Suggestions after a dot or Ctrl+Space, docs on hover, parameter hints in ( ).' },
  { id: 'full', label: 'Full', blurb: 'Like VS Code: suggestions pop up as you type.' },
  { id: 'off', label: 'Off', blurb: 'No hints. The 📖 Reference stays one click away.' },
]

export function introSeen(): boolean {
  try {
    return localStorage.getItem(INTRO) === 'done'
  } catch {
    return true
  }
}
export function markIntroSeen() {
  try {
    localStorage.setItem(INTRO, 'done')
  } catch {
    /* ignore */
  }
}
