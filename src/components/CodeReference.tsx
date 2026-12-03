import { useMemo, useState, useSyncExternalStore } from 'react'
import { motion } from 'framer-motion'
import { searchRef } from '../lib/codeHelp/engine'
import { JS_REF } from '../lib/codeHelp/javascript'
import { HINT_MODES, hintPrefs } from '../lib/codeHelp/prefs'
import { PY_REF } from '../lib/codeHelp/python'
import { OWNER_LABEL, type RefEntry } from '../lib/codeHelp/types'
import { frame } from '../lib/frame'
import type { Language } from '../lib/problems'

const GROUPS: Record<Language, { id: string; label: string; owners: string[] }[]> = {
  python: [
    { id: 'all', label: 'All', owners: [] },
    { id: 'builtin', label: 'Built-ins', owners: ['builtin'] },
    { id: 'list', label: 'list', owners: ['list'] },
    { id: 'str', label: 'str', owners: ['str'] },
    { id: 'dict', label: 'dict', owners: ['dict'] },
    { id: 'set', label: 'set / tuple', owners: ['set', 'tuple'] },
    { id: 'collections', label: 'Counter · deque', owners: ['collections', 'Counter', 'deque', 'OrderedDict'] },
    { id: 'heapq', label: 'heapq · bisect', owners: ['heapq', 'bisect'] },
    { id: 'more', label: 'math · itertools', owners: ['math', 'itertools', 'functools'] },
    { id: 'syntax', label: 'Syntax', owners: ['syntax'] },
  ],
  javascript: [
    { id: 'all', label: 'All', owners: [] },
    { id: 'Array', label: 'Array', owners: ['Array'] },
    { id: 'String', label: 'String', owners: ['String'] },
    { id: 'Map', label: 'Map · Set', owners: ['Map', 'Set'] },
    { id: 'Math', label: 'Math · Number', owners: ['Math', 'Number', 'Object'] },
    { id: 'global', label: 'Globals · syntax', owners: ['global', 'syntax'] },
  ],
}

function Card({ e, lang }: { e: RefEntry; lang: Language }) {
  const [open, setOpen] = useState(false)
  return (
    <button type="button" onClick={() => setOpen(!open)} className="block w-full rounded-xl p-2.5 text-left transition hover:brightness-110" style={{ background: 'var(--color-zinc-900)', border: '1px solid var(--color-zinc-700)' }} aria-expanded={open}>
      <span className="flex items-start gap-2">
        <code className="min-w-0 flex-1 font-mono text-[13px] font-semibold break-words text-croc-200">{e.sig}</code>
        {e.cost && <span className="shrink-0 rounded-full bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-amber-300" title="Time complexity">⏱ {e.cost}</span>}
      </span>
      <span className="mt-0.5 block text-[13px] text-zinc-200">{e.doc}</span>
      <span className="mt-0.5 block font-ui text-[10px] font-bold text-zinc-500 uppercase">{OWNER_LABEL[e.owner] ?? e.owner}{(e.ex || e.warn) && !open ? ' · tap for example' : ''}</span>
      {open && e.ex && <pre className="mt-1.5 overflow-x-auto rounded-lg bg-zinc-950 p-2 font-mono text-[12px] text-zinc-100">{e.ex}</pre>}
      {open && e.warn && <span className="mt-1.5 block text-[12px] text-amber-200">⚠️ {e.warn}</span>}
      {open && lang === 'python' && e.ret && <span className="mt-1 block text-[11px] text-zinc-400">Returns: {e.ret}</span>}
    </button>
  )
}

/** SPEC §29 📖 The searchable reference (a W3Schools replacement that explains the language, never the solution). */
export function CodeReference({ lang, onClose }: { lang: Language; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [group, setGroup] = useState('all')
  const mode = useSyncExternalStore(hintPrefs.subscribe, hintPrefs.get, hintPrefs.get)
  const all = lang === 'python' ? PY_REF : JS_REF
  const list = useMemo(() => {
    const owners = GROUPS[lang].find((g) => g.id === group)?.owners ?? []
    return searchRef(owners.length ? all.filter((e) => owners.includes(e.owner)) : all, q)
  }, [all, lang, group, q])
  return (
    <motion.aside initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ duration: 0.18 }}
      className="absolute inset-y-0 right-0 z-30 flex w-full max-w-[400px] flex-col" style={frame({ edge: '#0b1a0f', fill: 'var(--color-zinc-950)', light: 'var(--color-zinc-900)' }, 2, undefined, 14)}
      aria-label={`${lang === 'python' ? 'Python' : 'JavaScript'} reference`}>
      <div className="flex items-center gap-2 px-3 pt-2.5">
        <p className="flex-1 font-ui text-sm font-extrabold">📖 {lang === 'python' ? 'Python' : 'JavaScript'} reference</p>
        <button onClick={onClose} className="font-ui text-zinc-400 hover:text-white" aria-label="Close reference">✕</button>
      </div>
      <div className="px-3 pt-2">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={lang === 'python' ? 'Search: "reverse", "queue", "frequency", "sort"…' : 'Search: "sort", "last item", "dedupe"…'}
          className="w-full rounded-lg border-2 border-zinc-700 bg-zinc-900 px-2.5 py-1.5 font-ui text-sm text-zinc-100 outline-none focus:border-croc-500" />
      </div>
      <div className="no-scrollbar flex gap-1 overflow-x-auto px-3 py-2">
        {GROUPS[lang].map((g) => (
          <button key={g.id} onClick={() => setGroup(g.id)} className={`shrink-0 rounded-full px-2 py-0.5 font-ui text-[11px] font-bold ${group === g.id ? 'bg-croc-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300 hover:text-white'}`}>{g.label}</button>
        ))}
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-2">
        {list.map((e) => <Card key={`${e.owner}.${e.sig}`} e={e} lang={lang} />)}
        {list.length === 0 && <p className="py-6 text-center font-ui text-sm text-zinc-400">Nothing matches "{q}". Try a plainer word, like "remove" or "count".</p>}
      </div>
      <div className="border-t border-zinc-800 px-3 py-2">
        <p className="font-ui text-[11px] text-zinc-400">In the editor: type <b className="text-zinc-200">.</b> after a variable · hover a name · <b className="text-zinc-200">Ctrl+Space</b> anywhere.</p>
        <div className="mt-1.5 flex items-center gap-1" role="radiogroup" aria-label="Code hints">
          <span className="mr-1 font-ui text-[11px] font-bold text-zinc-400">Hints:</span>
          {HINT_MODES.map((m) => (
            <button key={m.id} role="radio" aria-checked={mode === m.id} title={m.blurb} onClick={() => hintPrefs.set(m.id)}
              className={`rounded-full px-2 py-0.5 font-ui text-[11px] font-bold ${mode === m.id ? 'bg-amber-300 text-zinc-950' : 'bg-zinc-800 text-zinc-300'}`}>{m.label}</button>
          ))}
        </div>
      </div>
    </motion.aside>
  )
}
