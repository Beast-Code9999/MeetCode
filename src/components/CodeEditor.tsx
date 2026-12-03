import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import Editor, { type BeforeMount } from '@monaco-editor/react'
import { AnimatePresence, motion, useAnimate, useReducedMotion } from 'framer-motion'
import type { Language } from '../lib/problems'
import type { Cosmetic } from '../lib/types'
import { useAuth } from '../hooks/useAuth'
import { useEquipped } from '../hooks/useEquipped'
import type { Workspace } from '../hooks/useWorkspace'
import { frame, PANEL_DARK, TONES } from '../lib/frame'
import { paramTypes } from '../lib/codeHelp/engine'
import { registerCodeHelp, setHintParams } from '../lib/codeHelp/monaco'
import { hintPrefs, introSeen, markIntroSeen } from '../lib/codeHelp/prefs'
import { CodeReference } from './CodeReference'
import { Chomp } from './pixel/Croc'

/** Default editor theme: night swamp. */
const SWAMP: Cosmetic = {
  id: 'meetcode-swamp',
  type: 'editor_theme',
  name: 'Night Swamp',
  source: 'default',
  data: { base: 'vs-dark', bg: '#0f1a14', fg: '#e1ecd8', accent: '#86dc4c', keyword: '#ff8f4f', string: '#ffc53d', number: '#3fd9c8', comment: '#5f7d68' },
}

const LANGS: { id: Language; label: string }[] = [
  { id: 'python', label: 'Python' },
  { id: 'javascript', label: 'JavaScript' },
]

const hex = (c?: string) => (c ?? '#ffffff').replace('#', '')

function defineTheme(monaco: Parameters<BeforeMount>[0], theme: Cosmetic) {
  const d = theme.data
  monaco.editor.defineTheme(theme.id, {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: '', foreground: hex(d.fg) },
      { token: 'keyword', foreground: hex(d.keyword) },
      { token: 'string', foreground: hex(d.string) },
      { token: 'number', foreground: hex(d.number) },
      { token: 'comment', foreground: hex(d.comment), fontStyle: 'italic' },
    ],
    colors: {
      'editor.background': d.bg ?? '#1e1e1e',
      'editor.foreground': d.fg ?? '#ffffff',
      'editorCursor.foreground': d.accent ?? '#ffffff',
      'editorLineNumber.foreground': (d.comment ?? '#888888') + 'aa',
      'editor.selectionBackground': (d.accent ?? '#888888') + '44',
    },
  })
}

interface Props {
  ws: Workspace
  /** Increment to trigger the failed-test shake. */
  shakeKey?: number
  flashKey?: number
  blurred?: boolean
  langLocked?: boolean
  className?: string
}

export function CodeEditor({ ws, shakeKey = 0, flashKey = 0, blurred = false, langLocked = false, className = '' }: Props) {
  const { profile } = useAuth()
  const { editorTheme: equippedTheme } = useEquipped(profile?.equipped)
  const editorTheme = equippedTheme ?? SWAMP
  const reduce = useReducedMotion()
  const [scope, animate] = useAnimate()

  useEffect(() => {
    if (shakeKey > 0 && !reduce && scope.current) void animate(scope.current, { x: [0, -6, 6, -4, 4, 0] }, { duration: 0.4 })
  }, [shakeKey, reduce, animate, scope])

  const beforeMount = useMemo<BeforeMount>(() => (monaco) => {
    defineTheme(monaco, editorTheme)
    registerCodeHelp(monaco)
  }, [editorTheme])

  // §29 code hints: the problem's parameter types help guess what `nums.` is
  useEffect(() => {
    setHintParams(paramTypes(ws.problem))
  }, [ws.problem])
  const mode = useSyncExternalStore(hintPrefs.subscribe, hintPrefs.get, hintPrefs.get)
  const [refOpen, setRefOpen] = useState(false)
  const [intro, setIntro] = useState(() => !introSeen())
  const closeIntro = (open: boolean) => {
    markIntroSeen()
    setIntro(false)
    if (open) setRefOpen(true)
  }
  // The editor runtime comes from the loader's CDN (monaco 0.55), where hover.enabled is a boolean;
  // the installed 0.57 type definitions describe it as 'on' | 'off', hence the cast.
  const hoverOn = (mode !== 'off') as unknown as 'on'
  const hintOptions = mode === 'off'
    ? { quickSuggestions: false, suggestOnTriggerCharacters: false, hover: { enabled: hoverOn }, parameterHints: { enabled: false } }
    : { quickSuggestions: mode === 'full', suggestOnTriggerCharacters: true, hover: { enabled: hoverOn, delay: 450 }, parameterHints: { enabled: true } }

  const bg = editorTheme.data.bg ?? '#0f1a14'

  return (
    <div ref={scope} className={`relative flex min-h-[18rem] flex-col overflow-hidden ${className}`} style={{ ...frame({ ...PANEL_DARK, fill: bg, light: bg, dark: bg }, 3, '#050b07') }}>
      <div className="flex items-center gap-2 bg-zinc-900 px-2 py-1.5" style={{ borderBottom: '3px solid #0b1a0f' }}>
        {LANGS.map((l) => (
          <button
            key={l.id}
            disabled={langLocked && ws.lang !== l.id}
            onClick={() => ws.setLang(l.id)}
            className={`px-2 py-0.5 font-ui text-xs font-bold disabled:opacity-30 ${ws.lang === l.id ? 'text-zinc-950' : 'text-zinc-400 hover:text-white'}`}
            style={ws.lang === l.id ? frame(TONES.croc.face, 1.5) : { border: '2px solid transparent', borderRadius: 9 }}
          >
            {l.label}
          </button>
        ))}
        {!ws.ready && <span className="ml-2 animate-pulse font-ui text-xs text-zinc-400">loading {ws.lang} runtime…</span>}
        <span className="ml-2 hidden font-ui text-xs text-zinc-500 sm:inline">🎨 {editorTheme.name}</span>
        <button onClick={() => { setRefOpen(!refOpen); if (intro) closeIntro(false) }} className={`ml-auto flex items-center gap-1 rounded-lg px-2 py-0.5 font-ui text-xs font-extrabold transition ${refOpen ? 'bg-amber-300 text-zinc-950' : 'bg-zinc-800 text-amber-300 hover:bg-zinc-700'}`} aria-pressed={refOpen} title="Search Python & JavaScript built-ins (Big-O, examples, gotchas)">
          📖 Reference{intro && <span className="rounded-full bg-hibiscus-400 px-1 text-[9px] text-white">NEW</span>}
        </button>
        <button onClick={ws.reset} className="font-ui text-xs text-zinc-500 hover:text-zinc-300">
          Reset
        </button>
      </div>
      <div className={`min-h-0 flex-1 transition ${blurred ? 'pointer-events-none blur-md' : ''}`}>
        <Editor
          language={ws.lang}
          theme={editorTheme.id}
          beforeMount={beforeMount}
          value={ws.code}
          onChange={(v) => ws.setCode(v ?? '')}
          options={{ minimap: { enabled: false }, fontSize: 14, fontFamily: "'JetBrains Mono Variable', Menlo, monospace", fontLigatures: true, tabSize: ws.lang === 'python' ? 4 : 2, scrollBeyondLastLine: false, automaticLayout: true, padding: { top: 8 }, wordBasedSuggestions: 'off', suggest: { showWords: false, preview: false }, fixedOverflowWidgets: true, ...hintOptions }}
        />
      </div>
      {mode !== 'off' && (
        <div className="flex items-center gap-2 bg-zinc-900 px-2 py-1 font-ui text-[11px] text-zinc-400" style={{ borderTop: '2px solid #0b1a0f' }}>
          <span aria-hidden>💡</span>
          <span className="min-w-0 flex-1 truncate">Type <b className="text-zinc-200">.</b> after a variable for its methods · hover a built-in for docs · <b className="text-zinc-200">Ctrl+Space</b> for suggestions</span>
          <button onClick={() => setRefOpen(true)} className="shrink-0 font-bold text-amber-300 hover:underline">📖 Reference</button>
        </div>
      )}
      <AnimatePresence>
        {refOpen && <CodeReference key="ref" lang={ws.lang} onClose={() => setRefOpen(false)} />}
        {intro && !refOpen && !blurred && (
          <motion.div key="intro" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            className="absolute top-11 right-2 z-30 w-[min(330px,calc(100%-1rem))] p-3" style={frame({ edge: '#6b4507', fill: '#2a1d0c', light: '#3a2a0e' }, 2, '#050b07', 14)} role="dialog" aria-label="New: code hints">
            <span className="absolute -top-2 right-24 h-3 w-3 rotate-45" style={{ background: '#2a1d0c', borderLeft: '2px solid #6b4507', borderTop: '2px solid #6b4507' }} />
            <div className="flex items-start gap-2">
              <Chomp pose="wink" scale={1.2} />
              <div className="min-w-0">
                <p className="font-ui text-sm font-extrabold text-amber-200">New: code hints!</p>
                <p className="mt-0.5 text-[13px] leading-snug text-zinc-100">Forgot a method? Type <b>.</b> after a variable to see its methods with Big-O, hover any built-in for a quick explanation, or open <b>📖 Reference</b> to search. It explains Python and JavaScript, never the answer.</p>
              </div>
            </div>
            <div className="mt-2 flex justify-end gap-2">
              <button onClick={() => closeIntro(false)} className="font-ui text-xs font-bold text-zinc-300 hover:text-white">Got it</button>
              <button onClick={() => closeIntro(true)} className="rounded-lg bg-amber-300 px-2.5 py-1 font-ui text-xs font-extrabold text-zinc-950">Show me</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {blurred && <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-5xl">🌫️</div>}
      {flashKey > 0 && (
        <motion.div key={flashKey} className="pointer-events-none absolute inset-0 bg-emerald-400" initial={{ opacity: 0.35 }} animate={{ opacity: 0 }} transition={{ duration: 0.9 }} />
      )}
    </div>
  )
}
