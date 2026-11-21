import { useEffect, useMemo } from 'react'
import Editor, { type BeforeMount } from '@monaco-editor/react'
import { motion, useAnimate, useReducedMotion } from 'framer-motion'
import type { Language } from '../lib/problems'
import type { Cosmetic } from '../lib/types'
import { useAuth } from '../hooks/useAuth'
import { useEquipped } from '../hooks/useEquipped'
import type { Workspace } from '../hooks/useWorkspace'
import { frame, PANEL_DARK, TONES } from '../lib/frame'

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
  }, [editorTheme])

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
        <button onClick={ws.reset} className="ml-auto font-ui text-xs text-zinc-500 hover:text-zinc-300">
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
          options={{ minimap: { enabled: false }, fontSize: 14, fontFamily: "'JetBrains Mono Variable', Menlo, monospace", fontLigatures: true, tabSize: ws.lang === 'python' ? 4 : 2, scrollBeyondLastLine: false, automaticLayout: true, padding: { top: 8 } }}
        />
      </div>
      {blurred && <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-5xl">🌫️</div>}
      {flashKey > 0 && (
        <motion.div key={flashKey} className="pointer-events-none absolute inset-0 bg-emerald-400" initial={{ opacity: 0.35 }} animate={{ opacity: 0 }} transition={{ duration: 0.9 }} />
      )}
    </div>
  )
}
