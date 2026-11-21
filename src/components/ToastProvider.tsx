import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ToastContext, type Toast } from '../lib/contexts'
import { frame, type FrameColors } from '../lib/frame'
import { CrocAvatar } from './pixel/Croc'

const TONE: Record<NonNullable<Toast['tone']>, FrameColors> = {
  info: { edge: '#0b1a0f', fill: '#1b2d23', light: '#24392d', dark: '#16261d' },
  success: { edge: '#0b1a0f', fill: '#1d4a1a', light: '#2a6324', dark: '#173d15' },
  error: { edge: '#0b1a0f', fill: '#4a1a1c', light: '#5e2225', dark: '#3a1214' },
  celebrate: { edge: '#0b1a0f', fill: '#5a3a0a', light: '#7a5212', dark: '#4a2f08' },
  shine: { edge: '#6b4507', fill: '#2a2108', light: '#3d300c', dark: '#211a06' },
}

let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((x) => x.id !== id)), [])

  const push = useCallback(
    (t: Omit<Toast, 'id'>) => {
      const id = nextId++
      setToasts((ts) => [...ts.slice(-5), { ...t, id }])
      const ms = t.duration ?? (t.actions ? 600_000 : 5000)
      setTimeout(() => dismiss(id), ms)
      return id
    },
    [dismiss],
  )

  const value = useMemo(() => ({ push, dismiss }), [push, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-4 z-[10000] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, x: 80, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 80 }}
              className={`pointer-events-auto relative overflow-hidden p-2.5 ${t.tone === 'shine' ? 'shine' : ''}`}
              style={frame(TONE[t.tone ?? 'info'], 2, '#050b07')}
            >
              <div className="flex gap-3">
                {t.croc ? <CrocAvatar pose={t.croc} size={36} bg="transparent" /> : t.emoji && <span className="text-2xl leading-none">{t.emoji}</span>}
                <div className="min-w-0 flex-1">
                  <p className="font-ui font-bold">{t.title}</p>
                  {t.body && <p className="text-sm text-zinc-300">{t.body}</p>}
                </div>
                <button onClick={() => dismiss(t.id)} className="self-start text-zinc-500 hover:text-zinc-200" aria-label="Dismiss">
                  ×
                </button>
              </div>
              {t.actions && (
                <div className="mt-2 flex justify-end gap-2">
                  {t.actions.map((a) => (
                    <button
                      key={a.label}
                      onClick={() => {
                        a.onClick()
                        dismiss(t.id)
                      }}
                      className={`px-press px-3 py-1 font-ui text-sm font-bold uppercase ${a.primary ? 'bg-croc-500 text-zinc-950 shadow-[0_3px_0_#235713]' : 'bg-zinc-700 shadow-[0_3px_0_#121c16]'}`}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}
