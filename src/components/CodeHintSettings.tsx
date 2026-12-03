import { useSyncExternalStore } from 'react'
import { HINT_MODES, hintPrefs } from '../lib/codeHelp/prefs'
import { frame, PANEL_DARK, TONES } from '../lib/frame'

/** SPEC §29 How chatty the editor's code hints are (per device). */
export function CodeHintSettings() {
  const mode = useSyncExternalStore(hintPrefs.subscribe, hintPrefs.get, hintPrefs.get)
  return (
    <div className="space-y-2">
      <p className="text-sm text-zinc-300">
        The editor knows Python and JavaScript: type <b className="text-white">.</b> after a variable for its methods (with Big-O), hover any built-in for a quick
        explanation, and open <b className="text-white">📖 Reference</b> above the editor to search everything. It explains the language, never the answer.
      </p>
      <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Code hints">
        {HINT_MODES.map((m) => {
          const on = mode === m.id
          return (
            <button key={m.id} role="radio" aria-checked={on} onClick={() => hintPrefs.set(m.id)} className="px-press p-2 text-left" style={frame(on ? TONES.croc.face : PANEL_DARK, 2, on ? TONES.croc.lip : '#060d09')}>
              <span className={`block font-ui text-sm font-extrabold ${on ? 'text-zinc-950' : 'text-zinc-100'}`}>{m.label}{m.id === 'gentle' ? ' (default)' : ''}</span>
              <span className={`block text-xs ${on ? 'text-zinc-900' : 'text-zinc-400'}`}>{m.blurb}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
